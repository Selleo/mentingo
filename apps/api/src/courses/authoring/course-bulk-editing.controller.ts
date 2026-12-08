import { Body, Controller, Patch, UsePipes } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { PERMISSIONS } from "@repo/shared";
import { Validate } from "nestjs-typebox";

import { BaseResponse } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { CourseService } from "src/courses/course.service";
import {
  bulkArchiveCourseResponseSchema,
  bulkArchiveCourseSchema,
  type BulkArchiveCourseBody,
  type BulkArchiveCourseResponse,
} from "src/courses/schemas/bulkArchiveCourse.schema";
import {
  bulkUpdateCourseCategoryResponseSchema,
  bulkUpdateCourseCategorySchema,
  type BulkUpdateCourseCategoryBody,
  type BulkUpdateCourseCategoryResponse,
} from "src/courses/schemas/bulkUpdateCourseCategory.schema";
import {
  bulkUpdateCourseStatusResponseSchema,
  bulkUpdateCourseStatusSchema,
  type BulkUpdateCourseStatusBody,
  type BulkUpdateCourseStatusResponse,
} from "src/courses/schemas/bulkUpdateCourseStatus.schema";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseBulkEditingController {
  constructor(private readonly courseService: CourseService) {}

  @Patch("bulk/status")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [{ type: "body", schema: bulkUpdateCourseStatusSchema }],
    response: bulkUpdateCourseStatusResponseSchema,
  })
  @ApiOperation({ operationId: "CourseController_bulkUpdateCourseStatus" })
  async bulkUpdateCourseStatus(
    @Body() body: BulkUpdateCourseStatusBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<BulkUpdateCourseStatusResponse>> {
    await this.courseService.bulkUpdateCourseStatus(body, currentUser);

    return new BaseResponse({ message: "adminCoursesView.toast.bulkStatusUpdateSuccessfully" });
  }

  @Patch("bulk/archive")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [{ type: "body", schema: bulkArchiveCourseSchema }],
    response: bulkArchiveCourseResponseSchema,
  })
  @ApiOperation({ operationId: "CourseController_bulkArchiveCourse" })
  async bulkArchiveCourse(
    @Body() body: BulkArchiveCourseBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<BulkArchiveCourseResponse>> {
    await this.courseService.bulkArchiveCourse(body, currentUser);
    return new BaseResponse({ message: "adminCoursesView.toast.bulkArchiveUpdateSuccessfully" });
  }

  @Patch("bulk/category")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [{ type: "body", schema: bulkUpdateCourseCategorySchema }],
    response: bulkUpdateCourseCategoryResponseSchema,
  })
  @ApiOperation({ operationId: "CourseController_bulkUpdateCourseCategory" })
  async bulkUpdateCourseCategory(
    @Body() body: BulkUpdateCourseCategoryBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<BulkUpdateCourseCategoryResponse>> {
    await this.courseService.bulkUpdateCourseCategory(body, currentUser);

    return new BaseResponse({ message: "adminCoursesView.toast.bulkCategoryUpdateSuccessfully" });
  }
}
