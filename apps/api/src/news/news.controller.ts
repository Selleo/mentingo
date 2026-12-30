import {
  Header,
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
  UsePipes,
} from "@nestjs/common";
import { AnyFilesInterceptor, FileInterceptor } from "@nestjs/platform-express";
import { ApiBody, ApiConsumes, ApiOperation } from "@nestjs/swagger";
import {
  ALLOWED_EXCEL_FILE_TYPES,
  ALLOWED_LESSON_IMAGE_FILE_TYPES,
  ALLOWED_PDF_FILE_TYPES,
  ALLOWED_PRESENTATION_FILE_TYPES,
  ALLOWED_VIDEO_FILE_TYPES,
  ALLOWED_WORD_FILE_TYPES,
  PERMISSIONS,
  RESOURCE_VISIBILITY,
  SupportedLanguages,
  ENTITY_TYPES,
  FEATURES,
  MAX_IMAGE_FILE_SIZE_BYTES,
} from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Request, Response } from "express";
import { Validate } from "nestjs-typebox";

import { BaseResponse, PaginatedResponse, UUIDSchema, UUIDType, baseResponse } from "src/common";
import { Public } from "src/common/decorators/public.decorator";
import { RequireFeature } from "src/common/decorators/require-feature.decorator";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";
import {
  transcriptResponse,
  type TranscriptResponse,
} from "src/file/transcripts/transcript.schema";
import { TranscriptService } from "src/file/transcripts/transcript.service";
import { filePreviewQuerySchema, FilePreviewQuery } from "src/file/types/file-preview.type";
import { getBaseFileTypePipe } from "src/file/utils/baseFileTypePipe";
import { buildFileTypeRegex } from "src/file/utils/fileTypeRegex";
import {
  assertEditorialCoverUploadGrant,
  assertEditorialUploadGrant,
} from "src/mcp/mcp-upload-grant.assertions";
import { McpRequest } from "src/mcp/mcp.types";
import { ValidateMultipartPipe } from "src/utils/pipes/validateMultipartPipe";

import { NewsService } from "./news.service";
import { CreateNews, createNewsSchema } from "./schemas/createNews.schema";
import {
  deleteNewsLanguageResponseSchema,
  deleteNewsResponseSchema,
  type DeleteNewsLanguageResponse,
  type DeleteNewsResponse,
} from "./schemas/deleteNews.schema";
import {
  previewNewsRequestSchema,
  previewNewsResponseSchema,
  type PreviewNewsRequest,
  type PreviewNewsResponse,
} from "./schemas/previewNews.schema";
import {
  createNewsResponseSchema,
  getNewsWithPlainContentSchema,
  paginatedNewsListResponseSchema,
  uploadNewsFileResponseSchema,
  type CreateNewsResponse,
  type GetNewsResponse,
  type GetNewsResponseWithPlainContent,
  type UploadNewsFileResponse,
} from "./schemas/selectNews.schema";
import {
  UpdateNews,
  updateNewsMultipartSchema,
  updateNewsSchema,
} from "./schemas/updateNews.schema";
import { uploadNewsFileSchema, type UploadNewsFile } from "./schemas/uploadNewsFile.schema";

@UsePipes(SanitizeRichTextPipe)
@Controller("news")
export class NewsController {
  constructor(
    private readonly transcriptService: TranscriptService,
    private readonly newsService: NewsService,
  ) {}

  @Get("drafts")
  @RequireFeature({ features: [FEATURES.NEWS] })
  @Validate({
    request: [
      { type: "query", name: "language", schema: supportedLanguagesSchema },
      { type: "query", name: "page", schema: Type.Optional(Type.Number({ minimum: 1 })) },
    ],
    response: paginatedNewsListResponseSchema,
  })
  @RequirePermission(PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN)
  async getDraftNewsList(
    @Query("language") language: SupportedLanguages,
    @Query("page") page = 1,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<PaginatedResponse<GetNewsResponse[]>> {
    const newsList = await this.newsService.getDraftNewsList(language, page, currentUser);

    return new PaginatedResponse(newsList);
  }

  @Post("preview")
  @RequireFeature({ features: [FEATURES.NEWS] })
  @Validate({
    request: [{ type: "body", schema: previewNewsRequestSchema }],
    response: baseResponse(previewNewsResponseSchema),
  })
  @RequirePermission(PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN)
  async generateNewsPreview(
    @Body() body: PreviewNewsRequest,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<PreviewNewsResponse>> {
    const { newsId, language, content } = body;
    const previewContent = await this.newsService.generateNewsPreview(
      newsId,
      language,
      content,
      currentUser,
    );

    return new BaseResponse({ parsedContent: previewContent });
  }

  @Public()
  @Get("news-resource/:resourceId/transcript")
  @Header("Cache-Control", "private, no-store")
  @RequireFeature({ features: [FEATURES.NEWS], allowUnregisteredUser: true })
  @Validate({
    request: [{ type: "param", schema: UUIDSchema, name: "resourceId" }],
    response: transcriptResponse,
  })
  async getNewsVideoTranscript(
    @Param("resourceId") resourceId: UUIDType,
    @CurrentUser() actor: CurrentUserType,
  ): Promise<BaseResponse<TranscriptResponse>> {
    await this.newsService.resolveNewsResource(resourceId, actor);
    return new BaseResponse(await this.transcriptService.read(resourceId));
  }

  @Public()
  @Get("news-resource/:resourceId")
  @RequireFeature({ features: [FEATURES.NEWS], allowUnregisteredUser: true })
  @Validate({
    request: [
      { type: "param", schema: UUIDSchema, name: "resourceId" },
      { type: "query", name: "preview", schema: filePreviewQuerySchema },
    ],
  })
  async getNewsResource(
    @Param("resourceId") resourceId: UUIDType,
    @Query("preview") preview: FilePreviewQuery,
    @CurrentUser() currentUser: CurrentUserType | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.newsService.getNewsResource(req, res, resourceId, currentUser, preview);
  }

  @Public()
  @Get(":id")
  @RequireFeature({ features: [FEATURES.NEWS], allowUnregisteredUser: true })
  @Validate({
    request: [
      { type: "param", name: "id", schema: UUIDSchema },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(getNewsWithPlainContentSchema),
  })
  async getNews(
    @Param("id") id: UUIDType,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser?: CurrentUserType,
  ): Promise<BaseResponse<GetNewsResponseWithPlainContent>> {
    const news = await this.newsService.getNews(id, language, currentUser);
    return new BaseResponse(news);
  }

  @Public()
  @Get()
  @RequireFeature({ features: [FEATURES.NEWS], allowUnregisteredUser: true })
  @Validate({
    request: [
      { type: "query", name: "language", schema: supportedLanguagesSchema },
      { type: "query", name: "page", schema: Type.Optional(Type.Number({ minimum: 1 })) },
    ],
    response: paginatedNewsListResponseSchema,
  })
  async getNewsList(
    @Query("language") language: SupportedLanguages,
    @Query("page") page = 1,
    @CurrentUser() currentUser?: CurrentUserType,
  ): Promise<PaginatedResponse<GetNewsResponse[]>> {
    const newsList = await this.newsService.getNewsList(language, page, currentUser);

    return new PaginatedResponse(newsList);
  }

  @Post()
  @RequireFeature({ features: [FEATURES.NEWS] })
  @Validate({
    request: [{ type: "body", schema: createNewsSchema }],
    response: baseResponse(createNewsResponseSchema),
  })
  @RequirePermission(PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN)
  async createNews(
    @Body() createNewsBody: CreateNews,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CreateNewsResponse>> {
    const createdNews = await this.newsService.createNews(createNewsBody, currentUser);

    return new BaseResponse(createdNews);
  }

  @Patch(":id")
  @UseInterceptors(AnyFilesInterceptor())
  @ApiConsumes("multipart/form-data")
  @ApiBody({ schema: updateNewsMultipartSchema })
  @RequireFeature({ features: [FEATURES.NEWS] })
  @Validate({
    request: [{ type: "param", name: "id", schema: UUIDSchema }],
    response: baseResponse(createNewsResponseSchema),
  })
  @RequirePermission(PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN)
  async updateNews(
    @Param("id") id: UUIDType,
    @Body(new ValidateMultipartPipe(updateNewsSchema), SanitizeRichTextPipe)
    updateNewsBody: UpdateNews,
    @UploadedFiles(
      getBaseFileTypePipe(
        buildFileTypeRegex(ALLOWED_LESSON_IMAGE_FILE_TYPES),
        MAX_IMAGE_FILE_SIZE_BYTES,
      ).build({
        fileIsRequired: false,
        errorHttpStatusCode: HttpStatus.BAD_REQUEST,
      }),
    )
    coverFiles: Express.Multer.File[] = [],
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<BaseResponse<CreateNewsResponse>> {
    if (request.mcpUploadGrant)
      assertEditorialCoverUploadGrant(
        request.mcpUploadGrant,
        ENTITY_TYPES.NEWS,
        id,
        coverFiles,
        updateNewsBody,
      );
    const updatedNews = await this.newsService.updateNews(
      id,
      updateNewsBody,
      currentUser,
      coverFiles,
    );

    return new BaseResponse(updatedNews);
  }

  @ApiOperation({ summary: "Add a new language to a news item" })
  @Post(":id")
  @RequireFeature({ features: [FEATURES.NEWS] })
  @Validate({
    request: [
      { type: "param", name: "id", schema: UUIDSchema },
      { type: "body", schema: createNewsSchema },
    ],
    response: baseResponse(createNewsResponseSchema),
  })
  @RequirePermission(PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN)
  async addNewLanguage(
    @Param("id") id: UUIDType,
    @Body() createLanguageBody: CreateNews,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CreateNewsResponse>> {
    const createdLanguage = await this.newsService.createNewsLanguage(
      id,
      createLanguageBody,
      currentUser,
    );

    return new BaseResponse(createdLanguage);
  }

  @Delete(":id/language")
  @RequireFeature({ features: [FEATURES.NEWS] })
  @Validate({
    request: [
      { type: "param", name: "id", schema: UUIDSchema },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(deleteNewsLanguageResponseSchema),
  })
  @RequirePermission(PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN)
  async deleteNewsLanguage(
    @Param("id") id: UUIDType,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<DeleteNewsLanguageResponse>> {
    const updatedNews = await this.newsService.deleteNewsLanguage(id, language, currentUser);

    return new BaseResponse(updatedNews);
  }

  @Delete(":id")
  @RequireFeature({ features: [FEATURES.NEWS] })
  @Validate({
    request: [{ type: "param", name: "id", schema: UUIDSchema }],
    response: baseResponse(deleteNewsResponseSchema),
  })
  @RequirePermission(PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN)
  async deleteNews(
    @Param("id") id: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<DeleteNewsResponse>> {
    const deletedNews = await this.newsService.deleteNews(id, currentUser);

    return new BaseResponse(deletedNews);
  }

  @Post(":id/upload")
  @RequireFeature({ features: [FEATURES.NEWS] })
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  @Validate({
    request: [
      { type: "param", name: "id", schema: UUIDSchema },
      { type: "body", schema: uploadNewsFileSchema },
    ],
    response: baseResponse(uploadNewsFileResponseSchema),
  })
  @RequirePermission(PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN)
  async uploadFileToNews(
    @Param("id") id: UUIDType,
    @Body(new ValidateMultipartPipe(uploadNewsFileSchema), SanitizeRichTextPipe)
    uploadNewsFileBody: UploadNewsFile,
    @UploadedFile(
      getBaseFileTypePipe(
        buildFileTypeRegex([
          ...ALLOWED_PDF_FILE_TYPES,
          ...ALLOWED_EXCEL_FILE_TYPES,
          ...ALLOWED_WORD_FILE_TYPES,
          ...ALLOWED_VIDEO_FILE_TYPES,
          ...ALLOWED_LESSON_IMAGE_FILE_TYPES,
          ...ALLOWED_PRESENTATION_FILE_TYPES,
        ]),
      ).build({ errorHttpStatusCode: HttpStatus.BAD_REQUEST }),
    )
    file: Express.Multer.File,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<BaseResponse<UploadNewsFileResponse>> {
    const { language, title, description } = uploadNewsFileBody;
    const visibility = uploadNewsFileBody.visibility ?? RESOURCE_VISIBILITY.PUBLIC;

    if (request.mcpUploadGrant) {
      assertEditorialUploadGrant(
        request.mcpUploadGrant,
        ENTITY_TYPES.NEWS,
        id,
        file,
        language,
        title,
        description,
        visibility,
      );
    }

    const fileData = await this.newsService.uploadFileToNews({
      newsId: id,
      file,
      language,
      title,
      description,
      visibility,
      currentUser,
    });

    return new BaseResponse(fileData);
  }
}
