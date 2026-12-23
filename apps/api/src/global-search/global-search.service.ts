import { Injectable } from "@nestjs/common";
import { PERMISSIONS, GLOBAL_SEARCH_MODES, GLOBAL_SEARCH_SEMANTIC_STATUSES } from "@repo/shared";

import { hasAnyPermission, hasPermission } from "src/common/permissions/permission.utils";
import { FileService } from "src/file/file.service";
import { IMAGE_QUALITY } from "src/file/image-variants/image-variant.constants";

import { GLOBAL_SEARCH_MIN_QUERY_LENGTH, SEARCH_ENTITY_TYPES } from "./global-search.constants";
import { GlobalSearchRepository } from "./global-search.repository";
import { buildSearchResultTree, limitLessonsPerCourse } from "./global-search.result-tree";
import { GLOBAL_SEARCH_LESSON_ACCESS } from "./global-search.types";
import { HybridSearchRepository } from "./hybrid-search.repository";
import { rankContentMatches } from "./hybrid-search.utils";
import { SemanticSearchEmbeddingService } from "./semantic-search-index.embedding.service";

import type { LessonWithParentRow, GlobalSearchReadOptions, MatchRow } from "./global-search.types";
import type {
  GlobalSearchMode,
  GlobalSearchResponse,
  GlobalSearchResult,
} from "./schemas/global-search.schema";
import type { SemanticSearchQueryEmbedding } from "./semantic-search-index.types";
import type { SupportedLanguages } from "@repo/shared";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class GlobalSearchService {
  constructor(
    private readonly globalSearchRepository: GlobalSearchRepository,
    private readonly fileService: FileService,
    private readonly hybridSearchRepository: HybridSearchRepository,
    private readonly semanticSearchEmbeddingService: SemanticSearchEmbeddingService,
  ) {}

  /**
   * Search for the navigation dialog: the result tree with short course groups plus the
   * keyword-only administrative lists. Per-type lists stay internal to MCP projections.
   */
  async searchResultTree(
    searchQuery: string,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
    mode: GlobalSearchMode = GLOBAL_SEARCH_MODES.KEYWORD,
  ): Promise<GlobalSearchResponse> {
    const { searchMode, semanticStatus, results, users, categories, groups } = await this.search(
      searchQuery,
      language,
      currentUser,
      mode,
    );
    return {
      ...(searchMode ? { searchMode } : {}),
      ...(semanticStatus ? { semanticStatus } : {}),
      results: limitLessonsPerCourse(results),
      users,
      categories,
      groups,
    };
  }

  /**
   * Full authorized search result: per-type lists and the uncapped result tree. Access is enforced
   * during retrieval and hydration; callers only project or regroup these rows.
   */
  async search(
    searchQuery: string,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
    mode: GlobalSearchMode = GLOBAL_SEARCH_MODES.KEYWORD,
    options: GlobalSearchReadOptions = {},
  ): Promise<GlobalSearchResult> {
    const trimmedQuery = searchQuery.trim();

    if (trimmedQuery.length < GLOBAL_SEARCH_MIN_QUERY_LENGTH) {
      return this.emptyResponse();
    }

    let queryEmbedding: SemanticSearchQueryEmbedding | undefined;
    let semanticStatus: GlobalSearchResult["semanticStatus"];
    if (mode === GLOBAL_SEARCH_MODES.HYBRID) {
      try {
        queryEmbedding = await this.semanticSearchEmbeddingService.embedQuery(trimmedQuery);
      } catch {
        semanticStatus = GLOBAL_SEARCH_SEMANTIC_STATUSES.UNAVAILABLE;
      }
      if (queryEmbedding) {
        // Readiness is judged in the query's own space; an OpenAI fallback query against a Luma
        // index reports pending and returns keyword results instead of mixing vectors.
        semanticStatus = (await this.hybridSearchRepository.hasCurrentChunks(
          currentUser,
          queryEmbedding.identity,
        ))
          ? GLOBAL_SEARCH_SEMANTIC_STATUSES.READY
          : GLOBAL_SEARCH_SEMANTIC_STATUSES.PENDING;
      }
    }
    // Keep source authorization in retrieval, then rank the eligible content globally.
    const candidateGroups = await Promise.all(
      Object.values(SEARCH_ENTITY_TYPES).map(async (entityType) => {
        if (
          options.contentOnly &&
          ((entityType === SEARCH_ENTITY_TYPES.LESSON && !options.includeLearnerLessons) ||
            entityType === SEARCH_ENTITY_TYPES.LEARNING_PATH)
        ) {
          return { keyword: [], semantic: [] };
        }
        const metadataOnly = Boolean(
          options.learnerOnly && entityType === SEARCH_ENTITY_TYPES.COURSE,
        );
        const learnerLessons = Boolean(
          options.includeLearnerLessons && entityType === SEARCH_ENTITY_TYPES.LESSON,
        );
        const args = [entityType, trimmedQuery, currentUser, metadataOnly] as const;
        const keyword = learnerLessons
          ? await this.hybridSearchRepository.findKeywordMatches(...args, true)
          : await this.hybridSearchRepository.findKeywordMatches(...args);
        let semantic: MatchRow[] = [];
        if (queryEmbedding) {
          semantic = await this.hybridSearchRepository.findSemanticMatches(
            entityType,
            queryEmbedding.embedding,
            currentUser,
            metadataOnly,
            learnerLessons,
            queryEmbedding.identity,
          );
        }
        return {
          keyword: keyword.map((match) => ({ ...match, entityType })),
          semantic: semantic.map((match) => ({ ...match, entityType })),
        };
      }),
    );
    const rankedMatches = rankContentMatches(
      candidateGroups.flatMap((group) => group.keyword),
      candidateGroups.flatMap((group) => group.semantic),
    );
    const matchesFor = (
      entityType: (typeof SEARCH_ENTITY_TYPES)[keyof typeof SEARCH_ENTITY_TYPES],
    ) => rankedMatches.filter((match) => match.entityType === entityType);
    const courseMatches = matchesFor(SEARCH_ENTITY_TYPES.COURSE);
    const lessonMatches = matchesFor(SEARCH_ENTITY_TYPES.LESSON);
    const learningPathMatches = matchesFor(SEARCH_ENTITY_TYPES.LEARNING_PATH);
    const newsMatches = matchesFor(SEARCH_ENTITY_TYPES.NEWS);
    const articleMatches = matchesFor(SEARCH_ENTITY_TYPES.ARTICLE);
    const qaMatches = matchesFor(SEARCH_ENTITY_TYPES.QA);

    const [
      allCourses,
      myCourses,
      availableCourses,
      learningPathsResults,
      lessonsResults,
      newsResults,
      articlesResults,
      qaResults,
      usersResults,
      categoriesResults,
      groupsResults,
    ] = await Promise.all([
      this.getAllCourses(courseMatches, language, currentUser),
      this.getMyCourses(courseMatches, language, currentUser, options.learnerOnly),
      this.getAvailableCourses(courseMatches, language, currentUser),
      options.contentOnly ? [] : this.getLearningPaths(learningPathMatches, language, currentUser),
      this.getLessons(lessonMatches, language, trimmedQuery, currentUser, options),
      this.getNews(newsMatches, language, currentUser),
      this.getArticles(articleMatches, language, currentUser),
      this.getQA(qaMatches, language, currentUser),
      options.contentOnly || options.excludePeople ? [] : this.getUsers(trimmedQuery, currentUser),
      options.contentOnly ? [] : this.getCategories(trimmedQuery, language, currentUser),
      options.contentOnly ? [] : this.getGroups(trimmedQuery, language, currentUser),
    ]);

    const lessonsWithParents = this.withPassages<LessonWithParentRow>(
      lessonsResults,
      lessonMatches,
    );
    const [response, resolvedLessons] = await Promise.all([
      this.resolveImageUrls({
        searchMode: mode,
        semanticStatus,
        allCourses: this.withPassages(allCourses, courseMatches),
        myCourses: this.withPassages(myCourses, courseMatches),
        availableCourses: this.withPassages(availableCourses, courseMatches),
        learningPaths: this.withPassages(learningPathsResults, learningPathMatches),
        lessons: lessonsWithParents.map(
          ({ courseThumbnailUrl: _thumbnail, courseCategory: _category, ...lesson }) => lesson,
        ),
        news: this.withPassages(newsResults, newsMatches),
        articles: this.withPassages(articlesResults, articleMatches),
        qa: this.withPassages(qaResults, qaMatches),
        users: usersResults,
        categories: categoriesResults,
        groups: groupsResults,
        results: [],
      }),
      this.resolveLessonParentImageUrls(lessonsWithParents),
    ]);

    return {
      ...response,
      results: buildSearchResultTree({
        // Enrolled/authored rows carry progress, so they win when a course appears in several lists.
        courseLists: [response.myCourses, response.allCourses, response.availableCourses],
        lessons: resolvedLessons,
        learningPaths: response.learningPaths,
        news: response.news,
        articles: response.articles,
        qa: response.qa,
      }),
    };
  }

  /** Resolve parent course thumbnails once per course for lessons whose course may not have matched. */
  private async resolveLessonParentImageUrls(
    lessons: LessonWithParentRow[],
  ): Promise<LessonWithParentRow[]> {
    const thumbnailKeys = [
      ...new Set(lessons.flatMap((lesson) => lesson.courseThumbnailUrl ?? [])),
    ];
    const resolvedUrls = new Map(
      await Promise.all(
        thumbnailKeys.map(
          async (key) =>
            [key, await this.fileService.getFileUrl(key, { quality: IMAGE_QUALITY.XXS })] as const,
        ),
      ),
    );
    return lessons.map((lesson) => ({
      ...lesson,
      courseThumbnailUrl: lesson.courseThumbnailUrl
        ? (resolvedUrls.get(lesson.courseThumbnailUrl) ?? null)
        : null,
    }));
  }

  private withPassages<T extends { id: string }>(rows: T[], matches: MatchRow[]): T[] {
    const byId = new Map(matches.map((match) => [match.entityId, match]));
    return rows.slice(0, 10).map((row) => {
      const match = byId.get(row.id as MatchRow["entityId"]);
      if (!match) return row;
      return {
        ...row,
        relevanceScore: match.rank,
        ...(match.matchedPassage
          ? {
              // Indexed text keeps source layout; collapse it so excerpts read as one line.
              ...(match.matchedVideo ? { matchedVideo: match.matchedVideo } : {}),
              matchedPassage: match.matchedPassage.replace(/\s+/g, " ").trim(),
              matchedAttachmentFileName: match.matchedAttachmentFileName ?? null,
            }
          : {}),
      };
    });
  }

  private async resolveImageUrls(response: GlobalSearchResult): Promise<GlobalSearchResult> {
    const [allCourses, myCourses, availableCourses, learningPaths, users] = await Promise.all([
      this.resolveCourseImageUrls(response.allCourses),
      this.resolveCourseImageUrls(response.myCourses),
      this.resolveCourseImageUrls(response.availableCourses),
      Promise.all(
        response.learningPaths.map(async (learningPath) => ({
          ...learningPath,
          thumbnailReference: learningPath.thumbnailReference
            ? await this.fileService.getFileUrl(learningPath.thumbnailReference, {
                quality: IMAGE_QUALITY.XXS,
              })
            : learningPath.thumbnailReference,
        })),
      ),
      Promise.all(
        response.users.map(async (user) => ({
          ...user,
          profilePictureUrl: user.profilePictureUrl
            ? await this.fileService.getFileUrl(user.profilePictureUrl, {
                quality: IMAGE_QUALITY.XXS,
              })
            : user.profilePictureUrl,
        })),
      ),
    ]);

    return {
      ...response,
      allCourses,
      myCourses,
      availableCourses,
      learningPaths,
      users,
    };
  }

  private resolveCourseImageUrls(courses: GlobalSearchResult["allCourses"]) {
    return Promise.all(
      courses.map(async (course) => ({
        ...course,
        thumbnailUrl: course.thumbnailUrl
          ? await this.fileService.getFileUrl(course.thumbnailUrl, { quality: IMAGE_QUALITY.XXS })
          : course.thumbnailUrl,
      })),
    );
  }

  private getAllCourses(
    matches: MatchRow[],
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    if (!hasPermission(currentUser.permissions, PERMISSIONS.COURSE_UPDATE)) return [];
    return this.globalSearchRepository.getCourseRows(matches, language);
  }

  private getMyCourses(
    matches: MatchRow[],
    language: SupportedLanguages,
    currentUser: CurrentUserType,
    learnerOnly = false,
  ) {
    if (hasPermission(currentUser.permissions, PERMISSIONS.COURSE_UPDATE_OWN)) {
      return this.globalSearchRepository.getCourseRows(matches, language, {
        authorId: currentUser.userId,
      });
    }

    if (!hasPermission(currentUser.permissions, PERMISSIONS.COURSE_READ_ASSIGNED)) return [];

    return this.globalSearchRepository.getCourseRows(matches, language, {
      enrolledStudentId: currentUser.userId,
      learnerVisibleOnly: learnerOnly,
    });
  }

  private getAvailableCourses(
    matches: MatchRow[],
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    if (!hasPermission(currentUser.permissions, PERMISSIONS.COURSE_READ)) return [];
    return this.globalSearchRepository.getCourseRows(matches, language, {
      publishedOnly: true,
      excludeArchived: true,
    });
  }

  private getLearningPaths(
    matches: MatchRow[],
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    if (!hasPermission(currentUser.permissions, PERMISSIONS.LEARNING_PATH_READ)) return [];

    return this.globalSearchRepository.getLearningPaths(matches, language, {
      userId: currentUser.userId,
      canReadOwn: hasAnyPermission(currentUser.permissions, [
        PERMISSIONS.LEARNING_PATH_UPDATE_OWN,
        PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN,
      ]),
    });
  }

  private getLessons(
    matches: MatchRow[],
    language: SupportedLanguages,
    searchQuery: string,
    currentUser: CurrentUserType,
    options: GlobalSearchReadOptions = {},
  ) {
    if (options.includeLearnerLessons)
      return this.globalSearchRepository.getLearnerLessons(matches, language, currentUser);
    if (options.contentOnly) return [];
    if (!hasPermission(currentUser.permissions, PERMISSIONS.COURSE_READ)) return [];

    if (hasPermission(currentUser.permissions, PERMISSIONS.COURSE_UPDATE)) {
      return this.globalSearchRepository.getLessons(matches, language, searchQuery, {
        userId: currentUser.userId,
        access: GLOBAL_SEARCH_LESSON_ACCESS.ALL,
      });
    }

    if (hasPermission(currentUser.permissions, PERMISSIONS.COURSE_UPDATE_OWN)) {
      return this.globalSearchRepository.getLessons(matches, language, searchQuery, {
        userId: currentUser.userId,
        access: GLOBAL_SEARCH_LESSON_ACCESS.OWN,
      });
    }

    return this.globalSearchRepository.getLessons(matches, language, searchQuery, {
      userId: currentUser.userId,
      access: GLOBAL_SEARCH_LESSON_ACCESS.ENROLLED,
    });
  }

  private getNews(matches: MatchRow[], language: SupportedLanguages, currentUser: CurrentUserType) {
    if (
      !hasAnyPermission(currentUser.permissions, [
        PERMISSIONS.NEWS_READ_PUBLIC,
        PERMISSIONS.NEWS_MANAGE,
        PERMISSIONS.NEWS_MANAGE_OWN,
      ])
    ) {
      return [];
    }

    return this.globalSearchRepository.getNews(
      matches,
      language,
      hasAnyPermission(currentUser.permissions, [
        PERMISSIONS.NEWS_MANAGE,
        PERMISSIONS.NEWS_MANAGE_OWN,
      ]),
    );
  }

  private getArticles(
    matches: MatchRow[],
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    if (
      !hasAnyPermission(currentUser.permissions, [
        PERMISSIONS.ARTICLE_READ_PUBLIC,
        PERMISSIONS.ARTICLE_MANAGE,
        PERMISSIONS.ARTICLE_MANAGE_OWN,
      ])
    ) {
      return [];
    }

    return this.globalSearchRepository.getArticles(
      matches,
      language,
      hasAnyPermission(currentUser.permissions, [
        PERMISSIONS.ARTICLE_MANAGE,
        PERMISSIONS.ARTICLE_MANAGE_OWN,
      ]),
    );
  }

  private getQA(matches: MatchRow[], language: SupportedLanguages, currentUser: CurrentUserType) {
    if (
      !hasAnyPermission(currentUser.permissions, [
        PERMISSIONS.QA_READ_PUBLIC,
        PERMISSIONS.QA_MANAGE,
        PERMISSIONS.QA_MANAGE_OWN,
      ])
    ) {
      return [];
    }

    return this.globalSearchRepository.getQA(matches, language);
  }

  private getUsers(searchQuery: string, currentUser: CurrentUserType) {
    if (!hasPermission(currentUser.permissions, PERMISSIONS.USER_MANAGE)) return [];
    return this.globalSearchRepository.getUsers(searchQuery);
  }

  private getCategories(
    searchQuery: string,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    if (
      !hasAnyPermission(currentUser.permissions, [
        PERMISSIONS.CATEGORY_READ,
        PERMISSIONS.CATEGORY_MANAGE,
      ])
    ) {
      return [];
    }

    return this.globalSearchRepository.getCategories(searchQuery, language);
  }

  private getGroups(
    searchQuery: string,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    if (
      !hasAnyPermission(currentUser.permissions, [PERMISSIONS.GROUP_READ, PERMISSIONS.GROUP_MANAGE])
    ) {
      return [];
    }

    return this.globalSearchRepository.getGroups(searchQuery, language);
  }

  private emptyResponse(): GlobalSearchResult {
    return {
      allCourses: [],
      myCourses: [],
      availableCourses: [],
      learningPaths: [],
      lessons: [],
      news: [],
      articles: [],
      qa: [],
      users: [],
      categories: [],
      groups: [],
      results: [],
    };
  }
}
