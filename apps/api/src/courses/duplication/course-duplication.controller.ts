import { Controller, Get, NotFoundException, Param, Post, UsePipes } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { PERMISSIONS } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Validate } from "nestjs-typebox";

import { baseResponse, BaseResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { CourseDuplicationService } from "src/courses/duplication/course-duplication.service";
import {
  courseDuplicationJobStatusResponseSchema,
  duplicateCourseResponseSchema,
  type CourseDuplicationJobStatusResponse,
  type DuplicateCourseResponse,
} from "src/courses/schemas/courseDuplication.schema";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseDuplicationController {
  constructor(private readonly courseDuplicationService: CourseDuplicationService) {}

  @Post(":courseId/duplicate")
  @RequirePermission(PERMISSIONS.COURSE_CREATE)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(duplicateCourseResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_duplicateCourse" })
  async duplicateCourse(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<DuplicateCourseResponse>> {
    const data = await this.courseDuplicationService.duplicateCourse(courseId, currentUser);
    return new BaseResponse(data);
  }

  @Get("duplication-jobs/:jobId")
  @RequirePermission(PERMISSIONS.COURSE_CREATE)
  @Validate({
    request: [{ type: "param", name: "jobId", schema: Type.String() }],
    response: baseResponse(courseDuplicationJobStatusResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_getCourseDuplicationJobStatus" })
  async getCourseDuplicationJobStatus(
    @Param("jobId") jobId: string,
  ): Promise<BaseResponse<CourseDuplicationJobStatusResponse>> {
    const status = await this.courseDuplicationService.getJobStatus(jobId);
    if (!status) throw new NotFoundException("courseDuplication.error.jobNotFound");

    return new BaseResponse(status);
  }
}
