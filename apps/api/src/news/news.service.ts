import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  ENTITY_TYPES,
  NEWS_STATUS,
  PERMISSIONS,
  isSupportedLanguage,
  type NewsStatus,
  type SupportedLanguages,
} from "@repo/shared";
import { escape, isEmpty, isEqual } from "lodash";
import { match } from "ts-pattern";

import { hasAnyPermission, hasPermission } from "src/common/permissions/permission.utils";
import { annotateVideoAutoplayAndBlockIndexesInContent } from "src/common/utils/annotateVideoAutoplayAndBlockIndexesInContent";
import { injectResourcesIntoContent } from "src/common/utils/injectResourcesIntoContent";
import { CreateNewsEvent, DeleteNewsEvent, NEWS_UPDATE_ACTIONS, UpdateNewsEvent } from "src/events";
import { RESOURCE_CATEGORIES, RESOURCE_RELATIONSHIP_TYPES } from "src/file/file.constants";
import { FileService } from "src/file/file.service";
import { IMAGE_QUALITY } from "src/file/image-variants/image-variant.constants";
import { FILE_DELIVERY_TYPE } from "src/file/types/file-delivery.type";
import { streamFileToResponse } from "src/file/utils/streamFileToResponse";
import { getVideoProviderFromReference } from "src/file/utils/videoProvider";
import { SEARCH_ENTITY_TYPES } from "src/global-search/global-search.constants";
import { SearchIndexService } from "src/global-search/search-index.service";
import { LocalizationService } from "src/localization/localization.service";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { ResourceLibraryService } from "src/resource-library/resource-library.service";
import { SettingsService } from "src/settings/settings.service";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { news } from "src/storage/schema";
import { getLocalizedText } from "src/utils/jsonb";

import {
  NEWS_COVER_FIELD_PREFIX,
  NEWS_ADJACENT_DIRECTIONS,
  NEWS_PAGE_SIZES,
  NEWS_RESOURCE_ID_REGEX,
  NEWS_SORT_COLUMNS,
  baseNewsTitle,
} from "./constants";
import { NewsRepository } from "./news.repository";

import type {
  CoverFiles,
  NewsCoverRecord,
  NewsPagination,
  NewsRecord,
  NewsUpdateValues,
  NewsVisibilityFilter,
  PublishNewsUpdateInput,
  StoredNewsResource,
  UploadNewsFileInput,
} from "./news.types";
import type { CreateNews } from "./schemas/createNews.schema";
import type { NewsResource, NewsResources } from "./schemas/selectNews.schema";
import type { UpdateNews, UpdateNewsTranslation } from "./schemas/updateNews.schema";
import type { Request, Response } from "express";
import type { NewsActivityLogSnapshot } from "src/activity-logs/types";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { ContentResource } from "src/common/utils/injectResourcesIntoContent";
import type { ImageQuality } from "src/file/image-variants/image-variant.types";
import type { FilePreviewFormat, FilePreviewOptions } from "src/file/types/file-preview.type";
import type { ResourceMetadata } from "src/file/types/resource-metadata.type";

const LOCALIZABLE_NEWS_FIELDS = ["title", "summary", "content"] as const;

@Injectable()
export class NewsService {
  constructor(
    private readonly newsRepository: NewsRepository,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly localizationService: LocalizationService,
    private readonly fileService: FileService,
    private readonly outboxPublisher: OutboxPublisher,
    private readonly settingsService: SettingsService,
    private readonly resourceLibraryService: ResourceLibraryService,
    private readonly searchIndexService: SearchIndexService,
  ) {}

  async createNews(createNewsBody: CreateNews, currentUser: CurrentUserType) {
    const { language } = createNewsBody;

    return this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
      const createdNews = await this.newsRepository.createNews({
        title: baseNewsTitle[language],
        language,
        authorId: currentUser.userId,
      });

      if (!createdNews) throw new BadRequestException("adminNewsView.toast.createError");

      const createdRecord = await this.findExistingNews(createdNews.id);

      await this.searchIndexService.refreshNews(createdNews.id);
      await this.outboxPublisher.publish(
        new CreateNewsEvent({
          newsId: createdNews.id,
          actor: currentUser,
          createdNews: this.buildNewsActivitySnapshot(createdRecord, language),
          language,
        }),
        transaction,
      );

      return createdNews;
    });
  }

  async updateNews(
    newsId: UUIDType,
    updateNewsBody: UpdateNews,
    currentUser: CurrentUserType,
    uploadedFiles: Express.Multer.File[] = [],
  ) {
    const { translations, ...sharedUpdate } = updateNewsBody;
    const coverFiles = this.mapCoverFiles(uploadedFiles);

    const updatedNews = await this.tenantDbRunnerService.transactionWithHandle(
      async (transaction) => {
        const existingNews = await this.lockManageableNews(newsId, currentUser);

        this.validateBatchUpdate(existingNews, translations, coverFiles, sharedUpdate.status);

        const newsUpdateValues = this.buildBatchUpdateData(
          existingNews,
          translations,
          sharedUpdate,
        );
        const hasNewsChanges = !isEmpty(newsUpdateValues);

        if (!hasNewsChanges && isEmpty(coverFiles)) {
          throw new BadRequestException("adminNewsView.toast.updateError");
        }

        if (hasNewsChanges) await this.newsRepository.updateNews(newsId, newsUpdateValues);

        if (translations.some((translation) => translation.content !== undefined)) {
          await this.resourceLibraryService.syncNewsAssetRelations(newsId);
        }

        await this.searchIndexService.refreshNews(newsId);
        await this.publishNewsUpdate({
          previousNews: existingNews,
          language: existingNews.baseLanguage,
          action: NEWS_UPDATE_ACTIONS.UPDATE,
          actor: currentUser,
          transaction,
        });

        const newsTitle = await this.newsRepository.findNewsTitle(
          newsId,
          existingNews.baseLanguage,
        );
        if (!newsTitle) throw new BadRequestException("adminNewsView.toast.updateError");

        return newsTitle;
      },
    );

    await this.replaceCoverImages(newsId, coverFiles, currentUser);

    return updatedNews;
  }

  async getNewsList(
    requestedLanguage: SupportedLanguages,
    page = 1,
    currentUser?: CurrentUserType,
  ) {
    await this.checkContentReadAccess(currentUser);

    const pagination = this.getNewsPagination(page);
    const canManageNews = this.canManageNews(currentUser);
    const filter = this.buildReaderFilter(requestedLanguage, currentUser, {
      requirePublished: true,
    });

    const [newsList, totalItems] = await Promise.all([
      this.newsRepository.findNewsPage({
        language: requestedLanguage,
        useBaseLanguageFallback: canManageNews,
        filter,
        sortBy: NEWS_SORT_COLUMNS.PUBLISHED_AT,
        pagination,
      }),
      this.newsRepository.countNews(filter),
    ]);

    return {
      data: await this.attachCoverImages(newsList, requestedLanguage, canManageNews),
      pagination: { totalItems, page: pagination.page, perPage: pagination.perPage },
    };
  }

  async getDraftNewsList(
    requestedLanguage: SupportedLanguages,
    page: number,
    currentUser: CurrentUserType,
  ) {
    return this.getManageableNewsList(requestedLanguage, page, currentUser, NEWS_STATUS.DRAFT);
  }

  async getManageableNewsList(
    requestedLanguage: SupportedLanguages,
    page: number,
    currentUser: CurrentUserType,
    status: NewsStatus,
  ) {
    await this.checkNewsEnabled(currentUser);

    const pagination = this.getNewsPagination(page);
    const filter: NewsVisibilityFilter = {
      status,
      ...(!this.canManageAllNews(currentUser) && { authorId: currentUser.userId }),
    };
    const sortBy = match(status)
      .with(NEWS_STATUS.DRAFT, () => NEWS_SORT_COLUMNS.CREATED_AT)
      .with(NEWS_STATUS.PUBLISHED, () => NEWS_SORT_COLUMNS.PUBLISHED_AT)
      .exhaustive();

    const [newsList, totalItems] = await Promise.all([
      this.newsRepository.findNewsPage({
        language: requestedLanguage,
        useBaseLanguageFallback: this.canManageNews(currentUser),
        filter,
        sortBy,
        pagination,
      }),
      this.newsRepository.countNews(filter),
    ]);

    return {
      data: await this.attachCoverImages(newsList, requestedLanguage, true),
      pagination: { totalItems, page: pagination.page, perPage: pagination.perPage },
    };
  }

  async deleteNewsLanguage(
    newsId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    return this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
      const existingNews = await this.lockManageableNews(newsId, currentUser, language);

      if (existingNews.availableLocales.length <= 1)
        throw new BadRequestException("adminNewsView.toast.minimumLanguageError");

      if (existingNews.baseLanguage === language)
        throw new BadRequestException("adminNewsView.toast.cannotRemoveBaseLanguage");

      const remainingLocales = existingNews.availableLocales.filter(
        (locale) => locale !== language,
      );
      const updatedNews = await this.newsRepository.removeNewsLanguage(
        newsId,
        language,
        remainingLocales,
      );

      if (!updatedNews) throw new BadRequestException("adminNewsView.toast.removeLanguageError");

      await this.searchIndexService.refreshNews(newsId);
      await this.publishNewsUpdate({
        previousNews: existingNews,
        language,
        action: NEWS_UPDATE_ACTIONS.REMOVE_LANGUAGE,
        actor: currentUser,
        transaction,
      });

      return updatedNews;
    });
  }

  async deleteNews(newsId: UUIDType, currentUser: CurrentUserType) {
    return this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
      const existingNews = await this.lockManageableNews(newsId, currentUser);
      const archivedNews = await this.newsRepository.archiveNews(newsId);

      if (!archivedNews) throw new BadRequestException("adminNewsView.toast.deleteError");

      await this.searchIndexService.deleteEntityDocuments({
        entityType: SEARCH_ENTITY_TYPES.NEWS,
        entityId: newsId,
      });
      await this.outboxPublisher.publish(
        new DeleteNewsEvent({
          newsId,
          actor: currentUser,
          baseLanguage: existingNews.baseLanguage,
          availableLocales: existingNews.availableLocales,
          title:
            getLocalizedText(existingNews.title, existingNews.baseLanguage, false) ?? undefined,
        }),
        transaction,
      );

      return archivedNews;
    });
  }

  async getNews(
    newsId: UUIDType,
    requestedLanguage: SupportedLanguages,
    currentUser?: CurrentUserType,
  ) {
    await this.checkContentReadAccess(currentUser);

    const canManageNews = this.canManageNews(currentUser);
    const filter = this.buildReaderFilter(requestedLanguage, currentUser, {
      requirePublished: !canManageNews,
      allowOwnDrafts: canManageNews,
    });

    const existingNews = await this.newsRepository.findNewsDetails(
      newsId,
      requestedLanguage,
      canManageNews,
      filter,
    );

    if (!existingNews) throw new NotFoundException("adminNewsView.toast.notFoundError");

    const resources = await this.getNewsResources(newsId, requestedLanguage, {
      coverFallbackLanguage: canManageNews ? existingNews.baseLanguage : undefined,
    });
    const contentWithResources = this.injectNewsResources(
      existingNews.content,
      resources.contentResources,
    );
    const adjacentNews = await this.getAdjacentNews(
      existingNews.id,
      existingNews.publishedAt,
      requestedLanguage,
      currentUser,
    );

    return {
      ...existingNews,
      content: contentWithResources ?? "",
      plainContent: existingNews.content ?? "",
      resources: resources.grouped,
      ...adjacentNews,
    };
  }

  async getNewsResource(
    req: Request,
    res: Response,
    resourceId: UUIDType,
    currentUser?: CurrentUserType,
    preview?: FilePreviewFormat,
  ) {
    const resource = await this.resolveNewsResource(resourceId, currentUser);

    return this.streamNewsResource(req, res, resource.reference, {
      contentType: resource.contentType,
      preview,
    });
  }

  async resolveNewsResource(resourceId: UUIDType, currentUser: CurrentUserType | undefined) {
    await this.checkContentReadAccess(currentUser);

    const resource = await this.newsRepository.findNewsResource(resourceId);

    if (!resource) throw new NotFoundException("newsView.resourceNotFound");

    if (!resource.entityId) {
      if (!this.canManageAllNews(currentUser)) {
        throw new NotFoundException("newsView.resourceNotFound");
      }

      return resource;
    }

    const ownerNews = await this.newsRepository.findNews(resource.entityId);

    if (!ownerNews || ownerNews.archived || !this.canReadNewsResources(ownerNews, currentUser)) {
      throw new NotFoundException("newsView.resourceNotFound");
    }

    return resource;
  }

  async createNewsLanguage(
    newsId: UUIDType,
    createNewsBody: CreateNews,
    currentUser: CurrentUserType,
  ) {
    const { language } = createNewsBody;

    return this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
      const existingNews = await this.lockManageableNews(newsId, currentUser);

      if (existingNews.availableLocales.includes(language))
        throw new BadRequestException("adminNewsView.toast.languageAlreadyExists");

      const createdLanguage = await this.newsRepository.updateNewsLocales(
        newsId,
        [...existingNews.availableLocales, language],
        language,
      );

      if (!createdLanguage)
        throw new BadRequestException("adminNewsView.toast.createLanguageError");

      await this.searchIndexService.refreshNews(newsId);
      await this.publishNewsUpdate({
        previousNews: existingNews,
        language,
        action: NEWS_UPDATE_ACTIONS.ADD_LANGUAGE,
        actor: currentUser,
        transaction,
      });

      return createdLanguage;
    });
  }

  async uploadFileToNews({
    newsId,
    file,
    language,
    title,
    description,
    visibility,
    currentUser,
  }: UploadNewsFileInput) {
    await this.findManageableNews(newsId, currentUser, language);

    const uploadedFile = await this.fileService.uploadResource({
      file,
      folder: this.getMonthlyFolderPath(),
      resource: RESOURCE_CATEGORIES.NEWS,
      title: { [language]: title },
      description: { [language]: description },
      currentUser,
      options: { folderIncludesResource: true, visibility },
    });

    return { resourceId: uploadedFile.resourceId };
  }

  async generateNewsPreview(
    newsId: UUIDType,
    language: SupportedLanguages,
    content: string,
    currentUser: CurrentUserType,
  ): Promise<string> {
    await this.checkNewsEnabled(currentUser);
    await this.findManageableNews(newsId, currentUser, language);

    const resources = await this.getNewsResources(newsId, language);

    return this.injectNewsResources(content, resources.contentResources) ?? content;
  }

  private getNewsPagination(page = 1): NewsPagination {
    const currentPage = Math.max(1, page);

    if (currentPage === 1) {
      return { page: currentPage, perPage: NEWS_PAGE_SIZES.FIRST_PAGE, offset: 0 };
    }

    return {
      page: currentPage,
      perPage: NEWS_PAGE_SIZES.LATER_PAGES,
      offset: NEWS_PAGE_SIZES.FIRST_PAGE + (currentPage - 2) * NEWS_PAGE_SIZES.LATER_PAGES,
    };
  }

  private async getAdjacentNews(
    currentNewsId: UUIDType,
    referenceDate: string | null,
    language: SupportedLanguages,
    currentUser?: CurrentUserType,
  ) {
    if (!referenceDate) return { nextNews: null, previousNews: null };

    const filter = this.buildReaderFilter(language, currentUser, {
      requirePublished: true,
      excludedId: currentNewsId,
    });

    const [nextNews, previousNews] = await Promise.all([
      this.newsRepository.findAdjacentNewsId(referenceDate, NEWS_ADJACENT_DIRECTIONS.NEXT, filter),
      this.newsRepository.findAdjacentNewsId(
        referenceDate,
        NEWS_ADJACENT_DIRECTIONS.PREVIOUS,
        filter,
      ),
    ]);

    return { nextNews, previousNews };
  }

  private async streamNewsResource(
    req: Request,
    res: Response,
    reference: string,
    options?: FilePreviewOptions,
  ) {
    const file = await this.fileService.getFileDeliveryWithPreview(reference, {
      ...options,
      range: req.headers.range,
    });

    if (file.type === FILE_DELIVERY_TYPE.REDIRECT) return res.redirect(file.url);

    if (!file.stream) throw new Error("Error fetching file stream");

    streamFileToResponse(res, file);
  }

  private async replaceCoverImages(
    newsId: UUIDType,
    coverFiles: CoverFiles,
    currentUser: CurrentUserType,
  ) {
    const coverUploads = Object.entries(coverFiles).flatMap(([language, coverFile]) =>
      isSupportedLanguage(language) && coverFile
        ? [this.replaceCoverImage(newsId, coverFile, language, currentUser)]
        : [],
    );

    await Promise.all(coverUploads);
  }

  private async replaceCoverImage(
    newsId: UUIDType,
    file: Express.Multer.File,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    const existingCovers = await this.fileService.getResourcesForEntity(
      newsId,
      ENTITY_TYPES.NEWS,
      RESOURCE_RELATIONSHIP_TYPES.COVER,
      language,
      { requireLanguage: true },
    );

    const uploadedCover = await this.fileService.uploadResource({
      file,
      folder: this.getMonthlyFolderPath("covers"),
      resource: RESOURCE_CATEGORIES.NEWS,
      entityId: newsId,
      entityType: ENTITY_TYPES.NEWS,
      relationshipType: RESOURCE_RELATIONSHIP_TYPES.COVER,
      title: { [language]: file.originalname },
      description: { [language]: "" },
      currentUser,
      options: { folderIncludesResource: true },
    });

    await this.fileService.archiveResources(existingCovers.map((cover) => cover.id));

    return uploadedCover;
  }

  private async getNewsResources(
    newsId: UUIDType,
    language: SupportedLanguages,
    options: { coverFallbackLanguage?: SupportedLanguages } = {},
  ) {
    const attachments = await this.fileService.getResourcesForEntity(
      newsId,
      ENTITY_TYPES.NEWS,
      RESOURCE_RELATIONSHIP_TYPES.ATTACHMENT,
      language,
      { quality: IMAGE_QUALITY.MD },
    );

    const flatList = attachments.map((attachment) => this.mapResourceToNewsResource(attachment));
    const groupedResources: NewsResources = {
      images: [],
      videos: [],
      attachments: [],
      coverImage: undefined,
    };

    flatList.forEach((resource) =>
      match(resource.contentType ?? "")
        .when(
          (contentType) => contentType.startsWith("image/"),
          () => groupedResources.images.push(resource),
        )
        .when(
          (contentType) => contentType.startsWith("video/"),
          () => groupedResources.videos.push(resource),
        )
        .otherwise(() => groupedResources.attachments.push(resource)),
    );

    const coverImages = await this.findCoverImages(
      [{ id: newsId, baseLanguage: options.coverFallbackLanguage ?? language }],
      language,
      {
        useBaseLanguageFallback: Boolean(options.coverFallbackLanguage),
        quality: IMAGE_QUALITY.LG,
      },
    );

    groupedResources.coverImage = coverImages.get(newsId);

    return {
      grouped: groupedResources,
      contentResources: attachments.map((attachment) => ({
        ...this.mapResourceToNewsResource(attachment),
        provider: getVideoProviderFromReference(attachment.reference),
      })),
    };
  }

  private async attachCoverImages<T extends { id: UUIDType; baseLanguage: SupportedLanguages }>(
    newsList: T[],
    requestedLanguage: SupportedLanguages,
    useBaseLanguageFallback: boolean,
  ): Promise<Array<T & { resources: NewsResources }>> {
    const coverImages = await this.findCoverImages(newsList, requestedLanguage, {
      useBaseLanguageFallback,
      quality: IMAGE_QUALITY.SM,
    });

    return newsList.map((newsItem) => ({
      ...newsItem,
      resources: {
        images: [],
        videos: [],
        attachments: [],
        coverImage: coverImages.get(newsItem.id),
      },
    }));
  }

  /**
   * Loads the covers of many news items in one query and picks, for each item, the cover of the
   * requested language, or of its base language when the fallback is allowed.
   */
  private async findCoverImages(
    newsItems: { id: UUIDType; baseLanguage: SupportedLanguages }[],
    requestedLanguage: SupportedLanguages,
    options: { useBaseLanguageFallback: boolean; quality: ImageQuality },
  ): Promise<Map<UUIDType, NewsResource>> {
    const covers = await this.newsRepository.findNewsCovers(newsItems.map(({ id }) => id));
    const coverImages = new Map<UUIDType, NewsResource>();

    await Promise.all(
      newsItems.map(async (newsItem) => {
        const coverLanguages = options.useBaseLanguageFallback
          ? [requestedLanguage, newsItem.baseLanguage]
          : [requestedLanguage];
        const newsCovers = covers.filter((cover) => cover.newsId === newsItem.id);

        for (const coverLanguage of coverLanguages) {
          const cover = newsCovers.find((newsCover) =>
            this.hasTranslation(newsCover.title, coverLanguage),
          );

          if (cover) {
            coverImages.set(
              newsItem.id,
              await this.mapCoverToNewsResource(cover, coverLanguage, options.quality),
            );
            return;
          }
        }
      }),
    );

    return coverImages;
  }

  private async mapCoverToNewsResource(
    cover: NewsCoverRecord,
    language: SupportedLanguages,
    quality: ImageQuality,
  ): Promise<NewsResource> {
    const fileUrl = await this.fileService
      .getFileUrl(cover.reference, { quality })
      .catch(() => cover.reference);

    return {
      id: cover.id,
      fileUrl,
      contentType: cover.contentType,
      title: getLocalizedText(cover.title, language, false) ?? "",
      description: getLocalizedText(cover.description, language, false) ?? "",
      fileName: this.extractOriginalFilename(cover.metadata),
    };
  }

  private hasTranslation(localizedValue: unknown, language: SupportedLanguages) {
    return (
      typeof localizedValue === "object" && localizedValue !== null && language in localizedValue
    );
  }

  private injectNewsResources(content: string | null, resources: ContentResource[]) {
    return injectResourcesIntoContent(content, resources, {
      resourceIdRegex: NEWS_RESOURCE_ID_REGEX,
      trackNodeTypes: ["video"],
      buildImageTag: (resource) => this.buildImageTag(resource),
    }).html;
  }

  private mapResourceToNewsResource(resource: StoredNewsResource): NewsResource {
    return {
      id: resource.id,
      fileUrl: resource.fileUrl,
      contentType: resource.contentType,
      title: typeof resource.title === "string" ? resource.title : undefined,
      description: typeof resource.description === "string" ? resource.description : undefined,
      fileName: this.extractOriginalFilename(resource.metadata),
    };
  }

  private buildImageTag(resource: NewsResource) {
    return `<img src="${escape(resource.fileUrl)}" alt="${escape(resource.title ?? "")}" />`;
  }

  private extractOriginalFilename(metadata: ResourceMetadata | null | undefined) {
    const originalFilename = metadata?.originalFilename;

    return typeof originalFilename === "string" ? originalFilename : undefined;
  }

  private getMonthlyFolderPath(suffix?: string) {
    const now = new Date();

    return [RESOURCE_CATEGORIES.NEWS, now.getFullYear(), now.getMonth() + 1, suffix]
      .filter(Boolean)
      .join("/");
  }

  private async publishNewsUpdate({
    previousNews,
    language,
    action,
    actor,
    transaction,
  }: PublishNewsUpdateInput) {
    const updatedNews = await this.findExistingNews(previousNews.id);
    const previousSnapshot = this.buildNewsActivitySnapshot(previousNews, language);
    const updatedSnapshot = this.buildNewsActivitySnapshot(updatedNews, language);

    if (isEqual(previousSnapshot, updatedSnapshot)) return;

    await this.outboxPublisher.publish(
      new UpdateNewsEvent({
        newsId: previousNews.id,
        actor,
        previousNewsData: previousSnapshot,
        updatedNewsData: updatedSnapshot,
        language,
        action,
      }),
      transaction,
    );
  }

  private buildNewsActivitySnapshot(
    newsRecord: NewsRecord,
    language?: SupportedLanguages,
  ): NewsActivityLogSnapshot {
    const snapshotLanguage = this.resolveSnapshotLanguage(newsRecord, language);

    return {
      id: newsRecord.id,
      title: getLocalizedText(newsRecord.title, snapshotLanguage, false) ?? "",
      summary: getLocalizedText(newsRecord.summary, snapshotLanguage, false) ?? "",
      status: newsRecord.status,
      isPublic: newsRecord.isPublic,
      publishedAt: newsRecord.publishedAt,
      authorId: newsRecord.authorId,
      baseLanguage: newsRecord.baseLanguage,
      availableLocales: newsRecord.availableLocales,
      translations: Object.fromEntries(
        newsRecord.availableLocales.map((locale) => [
          locale,
          {
            title: getLocalizedText(newsRecord.title, locale, false) ?? undefined,
            summary: getLocalizedText(newsRecord.summary, locale, false) ?? undefined,
            content: getLocalizedText(newsRecord.content, locale, false) ?? undefined,
          },
        ]),
      ),
    };
  }

  private resolveSnapshotLanguage(newsRecord: NewsRecord, language?: SupportedLanguages) {
    if (language && newsRecord.availableLocales.includes(language)) return language;

    return newsRecord.baseLanguage;
  }

  private async findExistingNews(newsId: UUIDType) {
    const existingNews = await this.newsRepository.findNews(newsId);

    if (!existingNews) throw new NotFoundException("adminNewsView.toast.notFoundError");

    return existingNews;
  }

  /**
   * Returns news the user may edit: any news for `NEWS_MANAGE`, own news for `NEWS_MANAGE_OWN`.
   * Archived and foreign news answer not found, so their existence is not revealed.
   */
  private async findManageableNews(
    newsId: UUIDType,
    currentUser: CurrentUserType,
    requiredLanguage?: SupportedLanguages,
  ) {
    const existingNews = await this.newsRepository.findNews(newsId);

    return this.assertManageableNews(existingNews, currentUser, requiredLanguage);
  }

  /** Locks the news row until the surrounding transaction ends, so concurrent edits queue up. */
  private async lockManageableNews(
    newsId: UUIDType,
    currentUser: CurrentUserType,
    requiredLanguage?: SupportedLanguages,
  ) {
    const existingNews = await this.newsRepository.findNewsForUpdate(newsId);

    return this.assertManageableNews(existingNews, currentUser, requiredLanguage);
  }

  private assertManageableNews(
    existingNews: NewsRecord | undefined,
    currentUser: CurrentUserType,
    requiredLanguage?: SupportedLanguages,
  ) {
    if (!existingNews || existingNews.archived || !this.canEditNews(existingNews, currentUser)) {
      throw new NotFoundException("adminNewsView.toast.notFoundError");
    }

    if (requiredLanguage && !existingNews.availableLocales.includes(requiredLanguage)) {
      throw new BadRequestException("adminNewsView.toast.invalidLanguageError");
    }

    return existingNews;
  }

  private buildReaderFilter(
    language: SupportedLanguages,
    currentUser: CurrentUserType | undefined,
    options: { requirePublished: boolean; allowOwnDrafts?: boolean; excludedId?: UUIDType },
  ): NewsVisibilityFilter {
    const canManageNews = this.canManageNews(currentUser);
    const readsOnlyOwnDrafts =
      options.allowOwnDrafts && canManageNews && !this.canManageAllNews(currentUser);

    return {
      ...(options.requirePublished && { status: NEWS_STATUS.PUBLISHED }),
      ...(!canManageNews && { locale: language }),
      ...(!currentUser && { publicOnly: true }),
      ...(readsOnlyOwnDrafts && currentUser && { publishedOrAuthoredBy: currentUser.userId }),
      ...(options.excludedId !== undefined && { excludedId: options.excludedId }),
    };
  }

  private async checkNewsEnabled(currentUser?: CurrentUserType) {
    const { newsEnabled, unregisteredUserNewsAccessibility } =
      await this.settingsService.getGlobalSettings();

    const hasAccess = Boolean(newsEnabled && (currentUser || unregisteredUserNewsAccessibility));

    if (!hasAccess) throw new BadRequestException({ message: "common.toast.noAccess" });
  }

  private async checkContentReadAccess(currentUser: CurrentUserType | undefined) {
    const { unregisteredUserNewsAccessibility } = await this.settingsService.getGlobalSettings();
    const hasAccess =
      this.canManageNews(currentUser) ||
      hasPermission(currentUser?.permissions, PERMISSIONS.NEWS_READ_PUBLIC) ||
      (!currentUser && unregisteredUserNewsAccessibility);

    if (!hasAccess) throw new BadRequestException({ message: "common.toast.noAccess" });
  }

  /** Signed-in readers see private news, visitors only public news, both only once published. */
  private canReadNewsResources(newsRecord: NewsRecord, currentUser?: CurrentUserType) {
    if (this.canEditNews(newsRecord, currentUser)) return true;

    return newsRecord.publishedAt !== null && (newsRecord.isPublic || Boolean(currentUser));
  }

  private canEditNews(newsRecord: NewsRecord, currentUser?: CurrentUserType) {
    if (this.canManageAllNews(currentUser)) return true;

    return this.canManageOwnNews(currentUser) && newsRecord.authorId === currentUser?.userId;
  }

  private canManageNews(currentUser?: CurrentUserType) {
    return hasAnyPermission(currentUser?.permissions, [
      PERMISSIONS.NEWS_MANAGE,
      PERMISSIONS.NEWS_MANAGE_OWN,
    ]);
  }

  private canManageAllNews(currentUser?: CurrentUserType) {
    return hasPermission(currentUser?.permissions, PERMISSIONS.NEWS_MANAGE);
  }

  private canManageOwnNews(currentUser?: CurrentUserType) {
    return Boolean(
      currentUser?.userId && hasPermission(currentUser.permissions, PERMISSIONS.NEWS_MANAGE_OWN),
    );
  }

  private mapCoverFiles(files: Express.Multer.File[]) {
    return files.reduce<CoverFiles>((covers, file) => {
      if (!file.fieldname.startsWith(NEWS_COVER_FIELD_PREFIX)) return covers;

      const language = file.fieldname.slice(NEWS_COVER_FIELD_PREFIX.length);

      if (!isSupportedLanguage(language))
        throw new BadRequestException("adminNewsView.toast.invalidLanguageError");

      return { ...covers, [language]: file };
    }, {});
  }

  private validateBatchUpdate(
    existingNews: NewsRecord,
    translations: UpdateNewsTranslation[],
    coverFiles: CoverFiles,
    requestedStatus?: UpdateNews["status"],
  ) {
    const translatedLanguages = new Set(translations.map((translation) => translation.language));

    if (translatedLanguages.size !== translations.length)
      throw new BadRequestException("adminNewsView.toast.updateError");

    const coverLanguages = Object.keys(coverFiles).filter(isSupportedLanguage);
    const hasUnknownLanguage = coverLanguages.some(
      (language) =>
        !existingNews.availableLocales.includes(language) && !translatedLanguages.has(language),
    );

    if (hasUnknownLanguage)
      throw new BadRequestException("adminNewsView.toast.invalidLanguageError");

    const resultingStatus = requestedStatus ?? existingNews.status;

    if (resultingStatus !== NEWS_STATUS.PUBLISHED) return;

    const resultingLocales = new Set([...existingNews.availableLocales, ...translatedLanguages]);
    const hasMissingTitle = [...resultingLocales].some((language) => {
      const requestedTitle = translations.find(
        (translation) => translation.language === language,
      )?.title;
      const title = requestedTitle ?? getLocalizedText(existingNews.title, language, false);

      return typeof title !== "string" || !title.trim();
    });

    if (hasMissingTitle) throw new BadRequestException("newsView.validation.titleRequired");
  }

  private buildBatchUpdateData(
    existingNews: NewsRecord,
    translations: UpdateNewsTranslation[],
    sharedUpdate: Omit<UpdateNews, "translations">,
  ): NewsUpdateValues {
    const localizedValues = translations
      .map((translation) => ({
        ...translation,
        ...(translation.content !== undefined && {
          content: annotateVideoAutoplayAndBlockIndexesInContent(translation.content) ?? "",
        }),
      }))
      .reduce<NewsUpdateValues>(
        (values, translation) => ({
          ...values,
          ...this.localizationService.updateLocalizableFields(
            LOCALIZABLE_NEWS_FIELDS,
            { title: news.title, summary: news.summary, content: news.content, ...values },
            translation,
            translation.language,
            true,
          ),
        }),
        {},
      );

    const addedLocales = [...new Set(translations.map(({ language }) => language))].filter(
      (language) => !existingNews.availableLocales.includes(language),
    );

    return {
      ...localizedValues,
      ...(addedLocales.length > 0 && {
        availableLocales: [...existingNews.availableLocales, ...addedLocales],
      }),
      ...(sharedUpdate.status !== undefined && {
        status: sharedUpdate.status,
        publishedAt: match(sharedUpdate.status)
          .with(NEWS_STATUS.PUBLISHED, () => new Date().toISOString())
          .with(NEWS_STATUS.DRAFT, () => null)
          .exhaustive(),
      }),
      ...(sharedUpdate.isPublic !== undefined && {
        isPublic: sharedUpdate.isPublic === true || sharedUpdate.isPublic === "true",
      }),
    };
  }
}
