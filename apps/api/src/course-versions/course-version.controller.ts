import { Body, Controller, Delete, Get, Param, Post } from "@nestjs/common";
import { PERMISSIONS } from "@repo/shared";
import { Validate } from "nestjs-typebox";

import { baseResponse, BaseResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { CurrentUserType } from "src/common/types/current-user.type";

import { CourseVersionLifecycleService } from "./course-version-lifecycle.service";
import {
  courseVersionOverviewSchema,
  publishCourseDraftSchema,
  type CourseVersionOverview,
  type PublishCourseDraftBody,
} from "./schemas/course-version.schema";

@Controller("course")
export class CourseVersionController {
  constructor(private readonly courseVersionLifecycleService: CourseVersionLifecycleService) {}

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
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(courseVersionOverviewSchema),
  })
  async startCourseDraft(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseVersionOverview>> {
    return new BaseResponse(
      await this.courseVersionLifecycleService.startDraft(courseId, currentUser),
    );
  }

  @Post(":courseId/versions/draft/publish")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "body", schema: publishCourseDraftSchema },
    ],
    response: baseResponse(courseVersionOverviewSchema),
  })
  async publishCourseDraft(
    @Param("courseId") courseId: UUIDType,
    @Body() body: PublishCourseDraftBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseVersionOverview>> {
    return new BaseResponse(
      await this.courseVersionLifecycleService.publishDraft(courseId, body, currentUser),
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
