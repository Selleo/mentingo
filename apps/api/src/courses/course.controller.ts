import {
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
  UploadedFile,
  UseInterceptors,
  UsePipes,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiConsumes } from "@nestjs/swagger";
import {
  ALLOWED_LESSON_IMAGE_FILE_TYPES,
  PERMISSIONS,
  SupportedLanguages,
  type PermissionKey,
  MAX_IMAGE_FILE_SIZE_BYTES,
} from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Request } from "express";
import { Validate } from "nestjs-typebox";

import { baseResponse, BaseResponse, UUIDSchema, type UUIDType } from "src/common";
import { Public } from "src/common/decorators/public.decorator";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { CourseService } from "src/courses/course.service";
import {
  getLessonSequenceEnabledSchema,
  supportedLanguagesSchema,
} from "src/courses/schemas/course.schema";
import { CreateCourseBody, createCourseSchema } from "src/courses/schemas/createCourse.schema";
import {
  commonShowBetaCourseSchema,
  commonShowCourseSchema,
} from "src/courses/schemas/showCourseCommon.schema";
import { UpdateCourseBody, updateCourseSchema } from "src/courses/schemas/updateCourse.schema";
import {
  updateCourseMediaSchema,
  type UpdateCourseMediaBody,
} from "src/courses/schemas/updateCourseMedia.schema";
import {
  updateCourseSettingsSchema,
  type UpdateCourseSettings,
} from "src/courses/schemas/updateCourseSettings.schema";
import { getBaseFileTypePipe } from "src/file/utils/baseFileTypePipe";
import { buildFileTypeRegex } from "src/file/utils/fileTypeRegex";
import { assertCourseUploadGrant } from "src/mcp/mcp-upload-grant.assertions";
import { MCP_UPLOAD_GRANT_KIND, McpRequest } from "src/mcp/mcp.types";
import { ValidateMultipartPipe } from "src/utils/pipes/validateMultipartPipe";

import {
  courseLookupResponseSchema,
  type CourseLookupResponse,
} from "./schemas/courseLookupResponse.schema";
import { getCourseSettingsSchema } from "./schemas/coursesSettings.schema";

import type { GetCourseSettings } from "./schemas/coursesSettings.schema";
import type { LessonSequenceEnabledResponse } from "src/courses/schemas/course.schema";
import type {
  CommonShowBetaCourse,
  CommonShowCourse,
} from "src/courses/schemas/showCourseCommon.schema";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseController {
  constructor(private readonly courseService: CourseService) {}

  @Public()
  @Get()
  @Validate({
    request: [
      { type: "query", name: "id", schema: Type.String(), required: true },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(commonShowCourseSchema),
  })
  async getCourse(
    @Query("id") idOrSlug: string,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser?: CurrentUserType,
  ): Promise<BaseResponse<CommonShowCourse>> {
    const course = await this.courseService.getCourse(idOrSlug, currentUser, language);
    return new BaseResponse(course);
  }

  @Public()
  @Get("lookup")
  @Validate({
    request: [
      { type: "query", name: "id", schema: Type.String(), required: true },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(courseLookupResponseSchema),
  })
  async lookupCourse(
    @Query("id") idOrSlug: string,
    @Query("language") language: SupportedLanguages,
    @CurrentUser("userId") currentUserId?: UUIDType,
    @CurrentUser("permissions") currentUserPermissions: PermissionKey[] = [],
  ): Promise<BaseResponse<CourseLookupResponse>> {
    const result = await this.courseService.lookupCourse(
      idOrSlug,
      language,
      currentUserId,
      currentUserPermissions,
    );

    return new BaseResponse(result);
  }

  @Get("beta-course-by-id")
  @RequirePermission(PERMISSIONS.COURSE_READ)
  @Validate({
    request: [
      { type: "query", name: "id", schema: UUIDSchema, required: true },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
      { type: "query", name: "courseVersionId", schema: UUIDSchema, required: false },
    ],
    response: baseResponse(commonShowBetaCourseSchema),
  })
  async getBetaCourseById(
    @Query("id") id: UUIDType,
    @Query("language") language: SupportedLanguages,
    @Query("courseVersionId") courseVersionId: UUIDType | undefined,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CommonShowBetaCourse>> {
    return new BaseResponse(
      await this.courseService.getBetaCourseById(id, language, currentUser, courseVersionId),
    );
  }

  @Post()
  @RequirePermission(PERMISSIONS.COURSE_CREATE)
  @Validate({
    request: [{ type: "body", schema: createCourseSchema }],
    response: baseResponse(Type.Object({ id: UUIDSchema, message: Type.String() })),
  })
  async createCourse(
    @Body() createCourseBody: CreateCourseBody,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: Request,
  ): Promise<BaseResponse<{ id: UUIDType; message: string }>> {
    const isPlaywrightTest = request.headers["x-playwright-test"];

    const { id } = await this.courseService.createCourse(
      createCourseBody,
      currentUser,
      !!isPlaywrightTest,
    );
    return new BaseResponse({ id, message: "Course created successfully" });
  }

  @Patch(":id/media")
  @UseInterceptors(FileInterceptor("image"))
  @ApiConsumes("multipart/form-data")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "param", name: "id", schema: UUIDSchema },
      {
        type: "body",
        schema: updateCourseMediaSchema,
        pipes: [new ValidateMultipartPipe(updateCourseMediaSchema)],
      },
    ],
    response: baseResponse(Type.Object({ message: Type.String() })),
  })
  async updateCourseMedia(
    @Param("id") id: UUIDType,
    @Body() updateCourseMediaBody: UpdateCourseMediaBody,
    @UploadedFile(
      getBaseFileTypePipe(
        buildFileTypeRegex(ALLOWED_LESSON_IMAGE_FILE_TYPES),
        MAX_IMAGE_FILE_SIZE_BYTES,
      ).build({
        fileIsRequired: false,
        errorHttpStatusCode: HttpStatus.BAD_REQUEST,
      }),
    )
    image: Express.Multer.File | undefined,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<BaseResponse<{ message: string }>> {
    if (request.mcpUploadGrant)
      assertCourseUploadGrant(
        request.mcpUploadGrant,
        MCP_UPLOAD_GRANT_KIND.THUMBNAIL,
        id,
        image,
        updateCourseMediaBody,
      );
    await this.courseService.updateCourseMedia(id, updateCourseMediaBody, currentUser, image);

    return new BaseResponse({ message: "Course updated successfully" });
  }

  @Patch(":id")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "param", name: "id", schema: UUIDSchema },
      { type: "body", schema: updateCourseSchema },
    ],
    response: baseResponse(Type.Object({ message: Type.String() })),
  })
  async updateCourse(
    @Param("id") id: UUIDType,
    @Body() updateCourseBody: UpdateCourseBody,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: Request,
  ): Promise<BaseResponse<{ message: string }>> {
    const isPlaywrightTest = request.headers["x-playwright-test"];

    await this.courseService.updateCourse(id, updateCourseBody, currentUser, !!isPlaywrightTest);

    return new BaseResponse({ message: "Course updated successfully" });
  }

  @Delete(":id/trailer")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [{ type: "param", name: "id", schema: UUIDSchema }],
    response: baseResponse(Type.Object({ message: Type.String() })),
  })
  async deleteCourseTrailer(
    @Param("id") id: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<{ message: string }>> {
    const data = await this.courseService.deleteCourseTrailer(id, currentUser);
    return new BaseResponse(data);
  }

  @Patch("update-has-certificate/:id")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "param", name: "id", schema: UUIDSchema },
      { type: "body", schema: Type.Object({ hasCertificate: Type.Boolean() }) },
    ],
    response: baseResponse(Type.Object({ message: Type.String() })),
  })
  async updateHasCertificate(
    @Param("id") id: UUIDType,
    @Body() body: { hasCertificate: boolean },
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<{ message: string }>> {
    await this.courseService.updateHasCertificate(id, body.hasCertificate, currentUser);

    return new BaseResponse({ message: "Course with certificate updated successfully" });
  }

  @Patch("settings/:courseId")
  @UseInterceptors(FileInterceptor("certificateSignature"))
  @ApiConsumes("multipart/form-data")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      {
        type: "body",
        schema: updateCourseSettingsSchema,
        pipes: [new ValidateMultipartPipe(updateCourseSettingsSchema)],
      },
    ],
    response: baseResponse(Type.Object({ message: Type.String() })),
  })
  async updateCourseSettings(
    @Param("courseId") courseId: UUIDType,
    @Body() body: UpdateCourseSettings,
    @UploadedFile(
      getBaseFileTypePipe(
        buildFileTypeRegex(ALLOWED_LESSON_IMAGE_FILE_TYPES),
        MAX_IMAGE_FILE_SIZE_BYTES,
      ).build({
        fileIsRequired: false,
        errorHttpStatusCode: HttpStatus.BAD_REQUEST,
      }),
    )
    certificateSignature: Express.Multer.File | null,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: McpRequest,
  ): Promise<BaseResponse<{ message: string }>> {
    if (request.mcpUploadGrant)
      assertCourseUploadGrant(
        request.mcpUploadGrant,
        MCP_UPLOAD_GRANT_KIND.CERTIFICATE_SIGNATURE,
        courseId,
        certificateSignature,
        body,
      );
    await this.courseService.updateCourseSettings(
      courseId,
      body,
      currentUser,
      certificateSignature,
    );

    return new BaseResponse({ message: "Course lesson settings updated successfully" });
  }

  @Get("settings/:courseId")
  @RequirePermission(PERMISSIONS.COURSE_READ_MANAGEABLE)
  @Validate({
    response: baseResponse(getCourseSettingsSchema),
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
  })
  async getCourseSettings(
    @Param("courseId") courseId: UUIDType,
  ): Promise<BaseResponse<GetCourseSettings>> {
    const data = await this.courseService.getCourseSettings(courseId);
    return new BaseResponse(data);
  }

  @Get("lesson-sequence-enabled/:courseId")
  @RequirePermission(PERMISSIONS.COURSE_READ)
  @Validate({
    response: baseResponse(getLessonSequenceEnabledSchema),
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
  })
  async getLessonSequenceEnabled(
    @Param("courseId") courseId: UUIDType,
  ): Promise<BaseResponse<LessonSequenceEnabledResponse>> {
    const data = await this.courseService.getCourseSequenceEnabled(courseId);

    return new BaseResponse(data);
  }
}
