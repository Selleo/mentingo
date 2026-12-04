import { Body, Controller, Get, Param, Post, UsePipes } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { PERMISSIONS } from "@repo/shared";
import { Validate } from "nestjs-typebox";

import { baseResponse, BaseResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CourseService } from "src/courses/course.service";
import {
  transferCourseOwnershipRequestSchema,
  TransferCourseOwnershipRequestBody,
  courseOwnershipCandidatesResponseSchema,
} from "src/courses/schemas/course.schema";

import type { CourseOwnershipCandidatesResponseBody } from "src/courses/schemas/course.schema";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseOwnershipController {
  constructor(private readonly courseService: CourseService) {}

  @Post("course-ownership/transfer")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE)
  @Validate({
    request: [{ type: "body", schema: transferCourseOwnershipRequestSchema }],
  })
  @ApiOperation({ operationId: "CourseController_transferCourseOwnership" })
  async transferCourseOwnership(@Body() transferData: TransferCourseOwnershipRequestBody) {
    return this.courseService.transferCourseOwnership(transferData);
  }

  @Get("course-ownership/:courseId")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(courseOwnershipCandidatesResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_getCourseOwnership" })
  async getCourseOwnership(
    @Param("courseId") courseId: UUIDType,
  ): Promise<BaseResponse<CourseOwnershipCandidatesResponseBody>> {
    return new BaseResponse(await this.courseService.getCourseOwnership(courseId));
  }
}
