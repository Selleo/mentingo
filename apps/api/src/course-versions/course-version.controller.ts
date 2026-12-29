import { Body, Controller, Delete, Get, Param, Post, Query } from "@nestjs/common";
import { PERMISSIONS, type SupportedLanguages } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Validate } from "nestjs-typebox";

import { baseResponse, BaseResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { CurrentUserType } from "src/common/types/current-user.type";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";

import { CourseVersionForcedSwitchService } from "./course-version-forced-switch.service";
import { CourseVersionHistoryService } from "./course-version-history.service";
import { CourseVersionLifecycleService } from "./course-version-lifecycle.service";
import { CourseVersionSwitchService } from "./course-version-switch.service";
import {
  courseDraftChangesSchema,
  courseVersionHistorySchema,
  courseVersionOverviewSchema,
  forceCourseVersionSwitchSchema,
  forcedCourseVersionSwitchSchema,
  learnerCourseVersionStatusSchema,
  startedCourseDraftSchema,
  type CourseDraftChanges,
  type CourseVersionHistory,
  type CourseVersionOverview,
  type ForceCourseVersionSwitchBody,
  type ForcedCourseVersionSwitch,
  type LearnerCourseVersionStatus,
  type StartedCourseDraft,
} from "./schemas/course-version.schema";

@Controller("course")
export class CourseVersionController {
  constructor(
    private readonly courseVersionLifecycleService: CourseVersionLifecycleService,
    private readonly courseVersionSwitchService: CourseVersionSwitchService,
    private readonly courseVersionForcedSwitchService: CourseVersionForcedSwitchService,
    private readonly courseVersionHistoryService: CourseVersionHistoryService,
  ) {}

  @Get(":courseId/versions/history")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(courseVersionHistorySchema),
  })
  async getCourseVersionHistory(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseVersionHistory>> {
    return new BaseResponse(
      await this.courseVersionHistoryService.getVersionHistory(courseId, currentUser),
    );
  }

  @Post(":courseId/versions/force-switch")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "body", schema: forceCourseVersionSwitchSchema },
    ],
    response: baseResponse(forcedCourseVersionSwitchSchema),
  })
  async forceCourseVersionSwitch(
    @Param("courseId") courseId: UUIDType,
    @Body() body: ForceCourseVersionSwitchBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<ForcedCourseVersionSwitch>> {
    return new BaseResponse(
      await this.courseVersionForcedSwitchService.requestForcedSwitch(courseId, body, currentUser),
    );
  }

  @Get(":courseId/versions/mine")
  @RequirePermission(PERMISSIONS.LEARNING_PROGRESS_UPDATE, PERMISSIONS.LEARNING_MODE_USE)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(learnerCourseVersionStatusSchema),
  })
  async getMyCourseVersion(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<LearnerCourseVersionStatus>> {
    return new BaseResponse(
      await this.courseVersionSwitchService.getLearnerVersionStatus(courseId, currentUser.userId),
    );
  }

  @Post(":courseId/versions/mine/switch")
  @RequirePermission(PERMISSIONS.LEARNING_PROGRESS_UPDATE, PERMISSIONS.LEARNING_MODE_USE)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(learnerCourseVersionStatusSchema),
  })
  async switchToNewestCourseVersion(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<LearnerCourseVersionStatus>> {
    return new BaseResponse(
      await this.courseVersionSwitchService.switchToNewestVersion(
        courseId,
        currentUser.userId,
        currentUser,
      ),
    );
  }

  @Get(":courseId/versions")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(courseVersionOverviewSchema),
  })
  async getCourseVersionOverview(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseVersionOverview>> {
    return new BaseResponse(
      await this.courseVersionLifecycleService.getVersionOverview(courseId, currentUser),
    );
  }

  @Post(":courseId/versions/draft")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "expectedVersionId", schema: UUIDSchema, required: false },
      {
        type: "query",
        name: "expectedVersionMinor",
        schema: Type.Integer({ minimum: 0 }),
        required: false,
      },
    ],
    response: baseResponse(startedCourseDraftSchema),
  })
  async startCourseDraft(
    @Param("courseId") courseId: UUIDType,
    @Query("expectedVersionId") expectedVersionId: UUIDType | undefined,
    @Query("expectedVersionMinor") expectedVersionMinor: number | undefined,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<StartedCourseDraft>> {
    return new BaseResponse(
      await this.courseVersionLifecycleService.startDraft(courseId, currentUser, {
        id: expectedVersionId,
        minor: expectedVersionMinor,
      }),
    );
  }

  @Post(":courseId/versions/draft/publish")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(courseVersionOverviewSchema),
  })
  async publishCourseDraft(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseVersionOverview>> {
    return new BaseResponse(
      await this.courseVersionLifecycleService.publishDraft(courseId, currentUser),
    );
  }

  @Get(":courseId/versions/draft/changes")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(courseDraftChangesSchema),
  })
  async getCourseDraftChanges(
    @Param("courseId") courseId: UUIDType,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseDraftChanges>> {
    return new BaseResponse(
      await this.courseVersionLifecycleService.getDraftChanges(courseId, language, currentUser),
    );
  }

  @Post(":courseId/versions/draft/publish-wording")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(courseVersionOverviewSchema),
  })
  async publishCourseDraftWording(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseVersionOverview>> {
    return new BaseResponse(
      await this.courseVersionLifecycleService.publishDraftWording(courseId, currentUser),
    );
  }

  @Delete(":courseId/versions/draft")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(courseVersionOverviewSchema),
  })
  async discardCourseDraft(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseVersionOverview>> {
    return new BaseResponse(
      await this.courseVersionLifecycleService.discardDraft(courseId, currentUser),
    );
  }
}
