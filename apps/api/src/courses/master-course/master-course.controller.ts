import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
  UsePipes,
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { PERMISSIONS } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Validate } from "nestjs-typebox";

import {
  baseResponse,
  BaseResponse,
  paginatedResponse,
  PaginatedResponse,
  UUIDSchema,
  type UUIDType,
} from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { ManagingTenantAdminGuard } from "src/common/guards/managing-tenant-admin.guard";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { MasterCourseService } from "src/courses/master-course/master-course.service";
import {
  masterCourseExportBodySchema,
  masterCourseExportCandidatesResponseSchema,
  masterCourseExportLinkSchema,
  masterCourseExportResponseSchema,
  masterCourseJobStatusResponseSchema,
  type MasterCourseExportBody,
  type MasterCourseExportCandidatesResponse,
} from "src/courses/schemas/masterCourse.schema";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class MasterCourseController {
  constructor(private readonly masterCourseService: MasterCourseService) {}

  @Post("master/:courseId/export")
  @UseGuards(ManagingTenantAdminGuard)
  @RequirePermission(PERMISSIONS.COURSE_EXPORT)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema, required: true },
      { type: "body", schema: masterCourseExportBodySchema, required: true },
    ],
    response: baseResponse(masterCourseExportResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_exportMasterCourse" })
  async exportMasterCourse(
    @Param("courseId") courseId: UUIDType,
    @Body() body: MasterCourseExportBody,
    @CurrentUser() actor: CurrentUserType,
  ) {
    const data = await this.masterCourseService.exportCourseToTenants(courseId, body, actor);
    return new BaseResponse(data);
  }

  @Get("master/:courseId/exports")
  @UseGuards(ManagingTenantAdminGuard)
  @RequirePermission(PERMISSIONS.COURSE_EXPORT)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema, required: true }],
    response: baseResponse(Type.Array(masterCourseExportLinkSchema)),
  })
  @ApiOperation({ operationId: "CourseController_getMasterCourseExports" })
  async getMasterCourseExports(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() actor: CurrentUserType,
  ) {
    const data = await this.masterCourseService.getCourseExports(courseId, actor);
    return new BaseResponse(data);
  }

  @Get("master/:courseId/export-candidates")
  @UseGuards(ManagingTenantAdminGuard)
  @RequirePermission(PERMISSIONS.COURSE_EXPORT)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema, required: true },
      { type: "query", name: "search", schema: Type.Optional(Type.String()) },
      { type: "query", name: "page", schema: Type.Optional(Type.Number()) },
      { type: "query", name: "perPage", schema: Type.Optional(Type.Number()) },
    ],
    response: paginatedResponse(masterCourseExportCandidatesResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_getMasterCourseExportCandidates" })
  async getMasterCourseExportCandidates(
    @Param("courseId") courseId: UUIDType,
    @Query("search") search: string | undefined,
    @Query("page") page: number | undefined,
    @Query("perPage") perPage: number | undefined,
    @CurrentUser() actor: CurrentUserType,
  ): Promise<PaginatedResponse<MasterCourseExportCandidatesResponse>> {
    return new PaginatedResponse(
      await this.masterCourseService.getCourseExportCandidates(courseId, actor, {
        search,
        page,
        perPage,
      }),
    );
  }

  @Get("master/export-jobs/:jobId")
  @UseGuards(ManagingTenantAdminGuard)
  @RequirePermission(PERMISSIONS.COURSE_EXPORT)
  @Validate({
    request: [{ type: "param", name: "jobId", schema: Type.String(), required: true }],
    response: baseResponse(masterCourseJobStatusResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_getMasterCourseJobStatus" })
  async getMasterCourseJobStatus(@Param("jobId") jobId: string) {
    const status = await this.masterCourseService.getJobStatus(jobId);
    if (!status) throw new NotFoundException("masterCourse.error.jobNotFound");
    return new BaseResponse(status);
  }
}
