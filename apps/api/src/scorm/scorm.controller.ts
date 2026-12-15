import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Head,
  Inject,
  NotFoundException,
  Options,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseInterceptors,
} from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { ApiBody, ApiConsumes } from "@nestjs/swagger";
import {
  DEFAULT_TUS_CHUNK_SIZE,
  PERMISSIONS,
  SCORM_IMPORT_ACTION,
  type SupportedLanguages,
  MAX_SCORM_PACKAGE_SIZE_BYTES,
} from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Request, Response } from "express";
import { Validate } from "nestjs-typebox";

import { baseResponse, BaseResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { CurrentUserType } from "src/common/types/current-user.type";
import {
  COURSE_LEARNING_TARGET_ENTITIES,
  COURSE_LEARNING_TARGET_FIELDS,
  COURSE_LEARNING_TARGET_SOURCES,
} from "src/course-repetition/course-learning-write.constants";
import { CourseLearningWrite } from "src/course-repetition/course-learning-write.interceptor";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";
import { revokeMcpUploadGrant } from "src/mcp/mcp-upload-grant-key";
import { assertScormTusGrant, assertScormUploadGrant } from "src/mcp/mcp-upload-grant.assertions";
import { McpRequest } from "src/mcp/mcp.types";
import { REDIS_CLIENT, type RedisClient } from "src/redis";
import { ValidateMultipartPipe } from "src/utils/pipes/validateMultipartPipe";

import { ScormContentAccessService } from "./content/scorm-content-access.service";
import { SCORM_CONTENT_ERROR_KEYS } from "./content/scorm-content.constants";
import {
  CreateScormCourseFiles,
  SCORM_PACKAGE_FIELD,
  SCORM_THUMBNAIL_FIELD,
  ValidateScormCourseFilesPipe,
} from "./pipes/validate-scorm-course-files.pipe";
import { CreateScormCourseBody, createScormCourseSchema } from "./schemas/createScormCourse.schema";
import {
  AttachScormLessonPackageBody,
  attachScormLessonPackageSchema,
  CreateScormLessonBody,
  createScormLessonSchema,
} from "./schemas/createScormLesson.schema";
import {
  renewScormContentSchema,
  renewScormContentResponseSchema,
  RenewScormContentBody,
} from "./schemas/scormContent.schema";
import {
  completeScormImportResponseSchema,
  initScormImportResponseSchema,
  initScormImportSchema,
  InitScormImportBody,
} from "./schemas/scormImport.schema";
import {
  scormLaunchResponseSchema,
  scormPreviewLaunchResponseSchema,
  ScormRuntimeCommitBody,
  scormRuntimeCommitResponseSchema,
  scormRuntimeCommitSchema,
  ScormRuntimeFinishBody,
  scormRuntimeFinishResponseSchema,
  scormRuntimeFinishSchema,
} from "./schemas/scormRuntime.schema";
import { assertSupportedTusVersion, parseTusMetadata, setTusHeaders } from "./scorm-tus-protocol";
import { SCORM_TUS_STATE_TTL } from "./scorm-tus-upload.constants";
import { ScormTusUploadService } from "./scorm-tus-upload.service";
import { ScormImportService } from "./services/scorm-import.service";
import { ScormRuntimeService } from "./services/scorm-runtime.service";

import type { RenewScormContentResponse } from "./schemas/scormContent.schema";
import type {
  CompleteScormImportResponse,
  InitScormImportResponse,
} from "./schemas/scormImport.schema";
import type {
  ScormLaunchResponse,
  ScormPreviewLaunchResponse,
  ScormRuntimeCommitResponse,
  ScormRuntimeFinishResponse,
} from "./schemas/scormRuntime.schema";

@Controller("scorm")
export class ScormController {
  constructor(
    private readonly scormImportService: ScormImportService,
    private readonly scormRuntimeService: ScormRuntimeService,
    private readonly scormTusUploadService: ScormTusUploadService,
    private readonly scormContentAccessService: ScormContentAccessService,
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
  ) {}

  @Post("import/init")
  @RequirePermission(
    PERMISSIONS.COURSE_CREATE,
    PERMISSIONS.COURSE_UPDATE,
    PERMISSIONS.COURSE_UPDATE_OWN,
  )
  @Validate({
    request: [{ type: "body", schema: initScormImportSchema }],
    response: initScormImportResponseSchema,
  })
  async initScormImport(
    @Body() body: InitScormImportBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<InitScormImportResponse> {
    const upload = await this.scormImportService.initTusImport({
      importRequest: body,
      currentUser,
    });

    await this.scormTusUploadService.createSession({
      ...upload,
      importRequest: body,
      currentUser,
    });

    return {
      packageId: upload.packageId,
      uploadId: upload.uploadId,
      tusEndpoint: "/api/scorm/import/tus",
      tusHeaders: {},
      expiresAt: new Date(Date.now() + SCORM_TUS_STATE_TTL).toISOString(),
      partSize: DEFAULT_TUS_CHUNK_SIZE,
    };
  }

  @Options("import/tus")
  async tusOptionsBase(@Res() res: Response) {
    setTusHeaders(res);
    return res.status(204).send();
  }

  @Options("import/tus/:packageId")
  async tusOptionsUpload(@Res() res: Response) {
    setTusHeaders(res);
    return res.status(204).send();
  }

  @Post("import/tus")
  @RequirePermission(
    PERMISSIONS.COURSE_CREATE,
    PERMISSIONS.COURSE_UPDATE,
    PERMISSIONS.COURSE_UPDATE_OWN,
  )
  async createTusUpload(
    @Req() req: McpRequest,
    @Res() res: Response,
    @CurrentUser("userId") currentUserId: UUIDType,
  ) {
    assertSupportedTusVersion(req);

    const metadata = parseTusMetadata(req.headers["upload-metadata"] as string | undefined);
    const packageId = metadata.uploadId as UUIDType | undefined;

    if (!packageId) {
      throw new BadRequestException("adminScorm.errors.uploadIdMissing");
    }
    if (req.mcpUploadGrant) assertScormTusGrant(req.mcpUploadGrant, packageId);

    const session = await this.scormTusUploadService.getSession(packageId);
    if (!session || session.userId !== currentUserId) {
      throw new BadRequestException("adminScorm.errors.uploadSessionNotFound");
    }

    const location = `/api/scorm/import/tus/${packageId}`;
    setTusHeaders(res, { Location: location });

    return res.status(201).send();
  }

  @Head("import/tus/:packageId")
  @RequirePermission(
    PERMISSIONS.COURSE_CREATE,
    PERMISSIONS.COURSE_UPDATE,
    PERMISSIONS.COURSE_UPDATE_OWN,
  )
  async getTusUpload(
    @Param("packageId") packageId: UUIDType,
    @Req() req: McpRequest,
    @Res() res: Response,
    @CurrentUser("userId") currentUserId: UUIDType,
  ) {
    assertSupportedTusVersion(req);
    if (req.mcpUploadGrant) assertScormTusGrant(req.mcpUploadGrant, packageId);

    const session = await this.scormTusUploadService.getSession(packageId);
    if (!session || session.userId !== currentUserId) {
      throw new BadRequestException("adminScorm.errors.uploadSessionNotFound");
    }

    setTusHeaders(res, {
      "Upload-Offset": String(session.offset),
      "Upload-Length": String(session.uploadLength),
    });

    return res.status(200).send();
  }

  @Patch("import/tus/:packageId")
  @RequirePermission(
    PERMISSIONS.COURSE_CREATE,
    PERMISSIONS.COURSE_UPDATE,
    PERMISSIONS.COURSE_UPDATE_OWN,
  )
  async patchTusUpload(
    @Param("packageId") packageId: UUIDType,
    @Req() req: McpRequest,
    @Res() res: Response,
    @CurrentUser("userId") currentUserId: UUIDType,
  ) {
    assertSupportedTusVersion(req);
    if (req.mcpUploadGrant) assertScormTusGrant(req.mcpUploadGrant, packageId);

    const uploadOffset = Number(req.headers["upload-offset"]);
    const chunk = req.body;

    if (Number.isNaN(uploadOffset)) {
      throw new BadRequestException("adminScorm.errors.uploadOffsetMissing");
    }

    const result = await this.scormTusUploadService.handlePatch(
      packageId,
      uploadOffset,
      chunk,
      currentUserId,
    );

    setTusHeaders(res, { "Upload-Offset": String(result.offset) });

    if (result.conflict) return res.status(409).send();

    return res.status(204).send();
  }

  @Post("import/:packageId/complete")
  @RequirePermission(
    PERMISSIONS.COURSE_CREATE,
    PERMISSIONS.COURSE_UPDATE,
    PERMISSIONS.COURSE_UPDATE_OWN,
  )
  @Validate({
    request: [{ type: "param", name: "packageId", schema: UUIDSchema }],
    response: baseResponse(completeScormImportResponseSchema),
  })
  async completeScormImport(
    @Param("packageId") packageId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<BaseResponse<CompleteScormImportResponse>> {
    if (request.mcpUploadGrant) assertScormTusGrant(request.mcpUploadGrant, packageId);
    const session = await this.scormTusUploadService.completeUpload(packageId, currentUser.userId);

    const result = await this.scormImportService.completeTusImport({ session, currentUser });

    await this.scormTusUploadService.clearSession(packageId);

    if (request.mcpUploadGrant && request.mcpUploadGrantToken) {
      await revokeMcpUploadGrant(this.redis, request.mcpUploadGrantToken);
    }

    return new BaseResponse(result);
  }

  @Post("course")
  @RequirePermission(PERMISSIONS.COURSE_CREATE)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: SCORM_PACKAGE_FIELD, maxCount: 1 },
        { name: SCORM_THUMBNAIL_FIELD, maxCount: 1 },
      ],
      { limits: { fileSize: MAX_SCORM_PACKAGE_SIZE_BYTES } },
    ),
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        categoryId: { type: "string", format: "uuid" },
        language: { type: "string" },
        status: { type: "string", enum: ["draft", "published", "private"] },
        thumbnailS3Key: { type: "string" },
        priceInCents: { type: "number" },
        currency: { type: "string" },
        hasCertificate: { type: "boolean" },
        scormPackage: { type: "string", format: "binary" },
        thumbnail: { type: "string", format: "binary" },
      },
      required: ["title", "description", "categoryId", "language", "scormPackage"],
    },
  })
  @Validate({
    response: baseResponse(Type.Object({ id: UUIDSchema, message: Type.String() })),
  })
  async createScormCourse(
    @Body(new ValidateMultipartPipe(createScormCourseSchema))
    createScormCourseBody: CreateScormCourseBody,
    @UploadedFiles(new ValidateScormCourseFilesPipe()) files: CreateScormCourseFiles,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<BaseResponse<{ id: UUIDType; message: string }>> {
    const scormPackage = files?.[SCORM_PACKAGE_FIELD]?.[0];
    if (!scormPackage) throw new BadRequestException("File is required");
    const thumbnail = files?.[SCORM_THUMBNAIL_FIELD]?.[0];
    if (request.mcpUploadGrant)
      assertScormUploadGrant(
        request.mcpUploadGrant,
        SCORM_IMPORT_ACTION.CREATE_COURSE,
        scormPackage,
        createScormCourseBody,
        undefined,
        thumbnail,
      );

    const thumbnailS3Key = await this.scormImportService.resolveThumbnailS3Key(
      createScormCourseBody.thumbnailS3Key,
      thumbnail,
      currentUser,
    );

    const isPlaywrightTest =
      !request.mcpUploadGrant && Boolean(request.headers["x-playwright-test"]);
    const { id } = await this.scormImportService.createCourseImport({
      scormPackage: scormPackage,
      metadata: {
        ...createScormCourseBody,
        thumbnailS3Key,
      },
      currentUser,
      isPlaywrightTest,
    });

    return new BaseResponse({
      id,
      message: "adminCourseView.toast.createCourseSuccessfully",
    });
  }

  @Post("lesson")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @UseInterceptors(
    FileFieldsInterceptor([{ name: SCORM_PACKAGE_FIELD, maxCount: 1 }], {
      limits: { fileSize: MAX_SCORM_PACKAGE_SIZE_BYTES },
    }),
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        chapterId: { type: "string", format: "uuid" },
        title: { type: "string" },
        language: { type: "string" },
        scormPackage: { type: "string", format: "binary" },
      },
      required: ["chapterId", "title", "language", "scormPackage"],
    },
  })
  @Validate({
    response: baseResponse(Type.Object({ id: UUIDSchema, message: Type.String() })),
  })
  async createScormLesson(
    @Body(new ValidateMultipartPipe(createScormLessonSchema))
    createScormLessonBody: CreateScormLessonBody,
    @UploadedFiles(new ValidateScormCourseFilesPipe()) files: CreateScormCourseFiles,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<BaseResponse<{ id: UUIDType; message: string }>> {
    const scormPackage = files?.[SCORM_PACKAGE_FIELD]?.[0];
    if (!scormPackage) throw new BadRequestException("File is required");
    if (request.mcpUploadGrant)
      assertScormUploadGrant(
        request.mcpUploadGrant,
        SCORM_IMPORT_ACTION.CREATE_LESSON,
        scormPackage,
        createScormLessonBody,
      );
    const { id } = await this.scormImportService.createLessonImport({
      scormPackage: scormPackage,
      metadata: createScormLessonBody,
      currentUser,
    });

    return new BaseResponse({
      id,
      message: "adminCourseView.curriculum.lesson.toast.scormLessonCreatedSuccessfully",
    });
  }

  @Patch("lesson/:lessonId/package")
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: SCORM_PACKAGE_FIELD, maxCount: 1 },
        { name: SCORM_THUMBNAIL_FIELD, maxCount: 1 },
      ],
      { limits: { fileSize: MAX_SCORM_PACKAGE_SIZE_BYTES } },
    ),
  )
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        language: { type: "string" },
        scormPackage: { type: "string", format: "binary" },
      },
      required: ["title", "language", "scormPackage"],
    },
  })
  @Validate({
    request: [{ type: "param", name: "lessonId", schema: UUIDSchema }],
    response: baseResponse(Type.Object({ id: UUIDSchema, message: Type.String() })),
  })
  async attachScormLessonPackage(
    @Param("lessonId") lessonId: UUIDType,
    @Body(new ValidateMultipartPipe(attachScormLessonPackageSchema))
    attachScormLessonPackageBody: AttachScormLessonPackageBody,
    @UploadedFiles(new ValidateScormCourseFilesPipe()) files: CreateScormCourseFiles,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<BaseResponse<{ id: UUIDType; message: string }>> {
    const scormPackage = files?.[SCORM_PACKAGE_FIELD]?.[0];
    if (!scormPackage) throw new BadRequestException("File is required");
    if (request.mcpUploadGrant)
      assertScormUploadGrant(
        request.mcpUploadGrant,
        SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE,
        scormPackage,
        attachScormLessonPackageBody,
        lessonId,
        files?.[SCORM_THUMBNAIL_FIELD]?.[0],
      );
    const { id } = await this.scormImportService.attachLessonPackage({
      lessonId,
      scormPackage: scormPackage,
      metadata: attachScormLessonPackageBody,
      currentUser,
    });

    return new BaseResponse({
      id,
      message: "adminCourseView.curriculum.lesson.toast.scormLessonPackageAttachedSuccessfully",
    });
  }

  @CourseLearningWrite({
    source: COURSE_LEARNING_TARGET_SOURCES.QUERY,
    field: COURSE_LEARNING_TARGET_FIELDS.LESSON_ID,
  })
  @Get("runtime/launch")
  @RequirePermission(PERMISSIONS.COURSE_READ)
  @Validate({
    request: [
      { type: "query" as const, name: "lessonId", schema: UUIDSchema },
      { type: "query" as const, name: "scoId", schema: Type.Optional(UUIDSchema) },
      { type: "query" as const, name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(scormLaunchResponseSchema),
  })
  async launchScormAttempt(
    @Query("lessonId") lessonId: UUIDType,
    @Query("scoId") scoId: UUIDType | undefined,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: Request,
  ): Promise<BaseResponse<ScormLaunchResponse>> {
    const launch = await this.scormContentAccessService.launchIsolatedRuntime(
      { lessonId, scoId, language, currentUser },
      request,
    );

    return new BaseResponse(launch);
  }

  @Get("runtime/preview")
  @RequirePermission(PERMISSIONS.COURSE_READ)
  @Validate({
    request: [
      { type: "query" as const, name: "lessonId", schema: UUIDSchema },
      { type: "query" as const, name: "scoId", schema: Type.Optional(UUIDSchema) },
      { type: "query" as const, name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(scormPreviewLaunchResponseSchema),
  })
  async launchScormPreview(
    @Query("lessonId") lessonId: UUIDType,
    @Query("scoId") scoId: UUIDType | undefined,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: Request,
  ): Promise<BaseResponse<ScormPreviewLaunchResponse>> {
    const launch = await this.scormContentAccessService.launchIsolatedPreviewRuntime(
      { lessonId, scoId, language, currentUser },
      request,
    );

    return new BaseResponse(launch);
  }

  @Post("runtime/content/renew")
  @RequirePermission(PERMISSIONS.COURSE_READ)
  @Validate({
    request: [{ type: "body", schema: renewScormContentSchema }],
    response: baseResponse(renewScormContentResponseSchema),
  })
  async renewScormContent(
    @Body() body: RenewScormContentBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<RenewScormContentResponse>> {
    const result = await this.scormContentAccessService.renewContentAccess(body.token, currentUser);
    return new BaseResponse(result);
  }

  @CourseLearningWrite({
    source: COURSE_LEARNING_TARGET_SOURCES.BODY,
    field: COURSE_LEARNING_TARGET_FIELDS.ATTEMPT_ID,
    entity: COURSE_LEARNING_TARGET_ENTITIES.SCORM,
  })
  @Post("runtime/commit")
  @RequirePermission(PERMISSIONS.COURSE_READ)
  @Validate({
    request: [{ type: "body", schema: scormRuntimeCommitSchema }],
    response: baseResponse(scormRuntimeCommitResponseSchema),
  })
  async commitScormAttempt(
    @Body() body: ScormRuntimeCommitBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<ScormRuntimeCommitResponse>> {
    const result = await this.scormRuntimeService.commitRuntime({
      body,
      currentUser,
      finish: false,
    });

    return new BaseResponse({
      committed: true,
      ...result,
    });
  }

  @CourseLearningWrite({
    source: COURSE_LEARNING_TARGET_SOURCES.BODY,
    field: COURSE_LEARNING_TARGET_FIELDS.ATTEMPT_ID,
    entity: COURSE_LEARNING_TARGET_ENTITIES.SCORM,
  })
  @Post("runtime/finish")
  @RequirePermission(PERMISSIONS.COURSE_READ)
  @Validate({
    request: [{ type: "body", schema: scormRuntimeFinishSchema }],
    response: baseResponse(scormRuntimeFinishResponseSchema),
  })
  async finishScormAttempt(
    @Body() body: ScormRuntimeFinishBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<ScormRuntimeFinishResponse>> {
    const result = await this.scormRuntimeService.commitRuntime({
      body,
      currentUser,
      finish: true,
    });

    return new BaseResponse({
      finished: true,
      ...result,
    });
  }

  @Get("content/:packageId/*")
  @RequirePermission(PERMISSIONS.COURSE_READ)
  @Validate({
    request: [{ type: "param", name: "packageId", schema: UUIDSchema }],
  })
  async streamScormContent(@Param("packageId") _packageId: UUIDType) {
    throw new NotFoundException(SCORM_CONTENT_ERROR_KEYS.NOT_FOUND);
  }
}
