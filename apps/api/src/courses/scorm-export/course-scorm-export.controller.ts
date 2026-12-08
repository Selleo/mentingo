import { Controller, Param, Post, Query, Req, UsePipes } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { PERMISSIONS } from "@repo/shared";
import { Request } from "express";
import { Validate } from "nestjs-typebox";

import { baseResponse, BaseResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { getRequestBaseUrl } from "src/common/helpers/getRequestBaseUrl";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";
import { CourseScormExportService } from "src/courses/scorm-export/course-scorm-export.service";
import { nativeArchiveJobResponseSchema } from "src/native-archive/schemas/native-archive.schema";
import { NativeArchiveJobService } from "src/native-archive/services/native-archive-job.service";

import type { SupportedLanguages } from "@repo/shared";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseScormExportController {
  constructor(
    private readonly courseScormExportService: CourseScormExportService,
    private readonly nativeArchiveJobService: NativeArchiveJobService,
  ) {}

  @Post(":courseId/scorm-export")
  @RequirePermission(PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema, required: true },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(nativeArchiveJobResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_exportCourseAsScorm" })
  async exportCourseAsScorm(
    @Param("courseId") courseId: UUIDType,
    @Query("language") language: SupportedLanguages | undefined,
    @CurrentUser() currentUser: CurrentUserType,
    @Req() request: Request,
  ) {
    await this.courseScormExportService.assertCanExport(courseId, currentUser);

    return new BaseResponse(
      await this.nativeArchiveJobService.enqueueScormExport(
        courseId,
        currentUser,
        language,
        getRequestBaseUrl(request),
      ),
    );
  }
}
