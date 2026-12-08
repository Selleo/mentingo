import { Body, Controller, Param, Patch, UsePipes } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { PERMISSIONS } from "@repo/shared";
import { Validate } from "nestjs-typebox";

import { baseResponse, BaseResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { CourseService } from "src/courses/course.service";
import {
  setCourseStudentModeResponseSchema,
  setCourseStudentModeSchema,
  type SetCourseStudentMode,
  type SetCourseStudentModeResponse,
} from "src/courses/schemas/setCourseStudentMode.schema";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseStudentModeController {
  constructor(private readonly courseService: CourseService) {}

  @Patch(":courseId/student-mode")
  @RequirePermission(PERMISSIONS.LEARNING_MODE_USE)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "body", schema: setCourseStudentModeSchema },
    ],
    response: baseResponse(setCourseStudentModeResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_setCourseStudentMode" })
  async setCourseStudentMode(
    @Param("courseId") courseId: UUIDType,
    @Body() body: SetCourseStudentMode,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<SetCourseStudentModeResponse>> {
    const data = await this.courseService.setCourseStudentMode(courseId, currentUser, body.enabled);

    return new BaseResponse(data);
  }
}
