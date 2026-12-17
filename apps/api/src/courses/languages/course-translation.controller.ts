import { Controller, Delete, Get, Param, Post, Query, UsePipes } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { PERMISSIONS, SupportedLanguages } from "@repo/shared";
import { Validate } from "nestjs-typebox";

import { baseResponse, BaseResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { CourseService } from "src/courses/course.service";
import { CourseTranslationService } from "src/courses/languages/course-translation.service";
import {
  courseMissingTranslationsResponseSchema,
  supportedLanguagesSchema,
  type CourseMissingTranslationsResponse,
} from "src/courses/schemas/course.schema";

import {
  courseTranslationStatusSchema,
  type CourseTranslationStatus,
} from "./course-translation-job.schema";
import { CourseTranslationJobService } from "./course-translation-job.service";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseTranslationController {
  constructor(
    private readonly courseService: CourseService,
    private readonly courseTranslationService: CourseTranslationService,
    private readonly courseTranslationJobService: CourseTranslationJobService,
  ) {}

  @Get("beta-course-missing-translations")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "query", name: "id", schema: UUIDSchema, required: true },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(courseMissingTranslationsResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_hasMissingTranslations" })
  async hasMissingTranslations(
    @Query("id") id: UUIDType,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseMissingTranslationsResponse>> {
    const hasMissingTranslations = await this.courseTranslationService.hasMissingTranslations(
      id,
      language,
      currentUser,
    );

    return new BaseResponse({ hasMissingTranslations });
  }

  @Post("beta-create-language/:courseId")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "query", name: "language", schema: supportedLanguagesSchema },
      { type: "param", name: "courseId", schema: UUIDSchema },
    ],
  })
  @ApiOperation({ operationId: "CourseController_createLanguage" })
  async createLanguage(
    @Query("language") language: SupportedLanguages,
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ) {
    await this.courseTranslationService.createLanguage(courseId, language, currentUser);
  }

  @Delete("language/:courseId")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
  })
  @ApiOperation({ operationId: "CourseController_deleteLanguage" })
  async deleteLanguage(
    @Param("courseId") courseId: UUIDType,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
  ) {
    return this.courseService.deleteLanguage(courseId, language, currentUser);
  }

  @Post(":courseId/translation-job")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(courseTranslationStatusSchema),
  })
  @ApiOperation({ operationId: "CourseController_startTranslationJob" })
  async startTranslationJob(
    @Param("courseId") courseId: UUIDType,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseTranslationStatus>> {
    return new BaseResponse(
      await this.courseTranslationJobService.start(courseId, language, currentUser),
    );
  }

  @Get(":courseId/translation-job")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(courseTranslationStatusSchema),
  })
  @ApiOperation({ operationId: "CourseController_getTranslationJob" })
  async getTranslationJob(
    @Param("courseId") courseId: UUIDType,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseTranslationStatus>> {
    return new BaseResponse(
      await this.courseTranslationJobService.status(courseId, language, currentUser),
    );
  }

  @Post("generate-translations/:courseId")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      {
        type: "query",
        name: "language",
        schema: supportedLanguagesSchema,
      },
      { type: "param", name: "courseId", schema: UUIDSchema },
    ],
  })
  @ApiOperation({ operationId: "CourseController_generateTranslations" })
  async generateTranslations(
    @Query("language") language: SupportedLanguages,
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ) {
    return this.courseTranslationService.generateMissingTranslations(
      courseId,
      language,
      currentUser,
    );
  }
}
