import { Body, Controller, Delete, Param, UsePipes } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { PERMISSIONS } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Validate } from "nestjs-typebox";

import { nullResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { CourseService } from "src/courses/course.service";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseDeletionController {
  constructor(private readonly courseService: CourseService) {}

  @Delete("deleteCourse/:id")
  @RequirePermission(PERMISSIONS.COURSE_DELETE)
  @Validate({
    request: [{ type: "param", name: "id", schema: UUIDSchema }],
    response: nullResponse(),
  })
  @ApiOperation({ operationId: "CourseController_deleteCourse" })
  async deleteCourse(
    @Param("id") id: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<null> {
    await this.courseService.deleteCourse(id, currentUser);

    return null;
  }

  @Delete("deleteManyCourses")
  @RequirePermission(PERMISSIONS.COURSE_DELETE)
  @Validate({
    request: [{ type: "body", schema: Type.Object({ ids: Type.Array(UUIDSchema) }) }],
    response: nullResponse(),
  })
  @ApiOperation({ operationId: "CourseController_deleteManyCourses" })
  async deleteManyCourses(
    @Body() body: { ids: UUIDType[] },
    @CurrentUser() currentUser: CurrentUserType,
  ) {
    return await this.courseService.deleteManyCourses(body.ids, currentUser);
  }
}
