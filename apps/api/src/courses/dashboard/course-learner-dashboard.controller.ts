import { Body, Controller, Get, Param, Post, Query, UsePipes } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { PERMISSIONS, SupportedLanguages } from "@repo/shared";
import { Validate } from "nestjs-typebox";

import { baseResponse, BaseResponse, nullResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import {
  courseRepetitionSchema,
  repeatCourseBodySchema,
  RepeatCourseBody,
} from "src/course-repetition/course-repetition.schema";
import { CourseRepetitionService } from "src/course-repetition/course-repetition.service";
import { CourseService } from "src/courses/course.service";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";
import {
  learningHistorySchema,
  studentCourseDashboardSummarySchema,
} from "src/courses/schemas/studentDashboard.schema";

import type { CourseRepetitionResponse } from "src/course-repetition/course-repetition.schema";
import type { LearningHistory } from "src/courses/schemas/studentDashboard.schema";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseLearnerDashboardController {
  constructor(
    private readonly courseService: CourseService,
    private readonly courseRepetitionService: CourseRepetitionService,
  ) {}

  @Get("dashboard-summary")
  @RequirePermission(PERMISSIONS.COURSE_READ_ASSIGNED)
  @Validate({
    request: [{ type: "query", name: "language", schema: supportedLanguagesSchema }],
    response: baseResponse(studentCourseDashboardSummarySchema),
  })
  @ApiOperation({ operationId: "CourseController_getStudentDashboardSummary" })
  async getStudentDashboardSummary(
    @Query("language") language: SupportedLanguages,
    @CurrentUser("userId") currentUserId: UUIDType,
  ) {
    return new BaseResponse(
      await this.courseService.getStudentDashboardSummary(currentUserId, language),
    );
  }

  @Get("learning-history")
  @RequirePermission(PERMISSIONS.COURSE_READ_ASSIGNED)
  @Validate({
    request: [{ type: "query", name: "language", schema: supportedLanguagesSchema }],
    response: baseResponse(learningHistorySchema),
  })
  @ApiOperation({ operationId: "CourseController_getLearningHistory" })
  async getLearningHistory(
    @Query("language") language: SupportedLanguages,
    @CurrentUser("userId") currentUserId: UUIDType,
  ): Promise<BaseResponse<LearningHistory>> {
    return new BaseResponse(await this.courseService.getLearningHistory(currentUserId, language));
  }

  @Post(":courseId/open")
  @RequirePermission(PERMISSIONS.COURSE_READ_ASSIGNED)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(nullResponse()),
  })
  @ApiOperation({ operationId: "CourseController_markCourseOpened" })
  async markCourseOpened(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser("userId") currentUserId: UUIDType,
  ) {
    await this.courseService.markCourseOpened(courseId, currentUserId);
    return new BaseResponse(null);
  }

  @Post(":courseId/repeat")
  @RequirePermission(PERMISSIONS.LEARNING_PROGRESS_UPDATE, PERMISSIONS.LEARNING_MODE_USE)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "body", schema: repeatCourseBodySchema },
    ],
    response: baseResponse(courseRepetitionSchema),
  })
  @ApiOperation({ operationId: "CourseController_repeatCourse" })
  async repeatCourse(
    @Param("courseId") courseId: UUIDType,
    @Body() body: RepeatCourseBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseRepetitionResponse>> {
    return new BaseResponse(
      await this.courseRepetitionService.repeat(courseId, currentUser.userId, body.currentStateId),
    );
  }
}
