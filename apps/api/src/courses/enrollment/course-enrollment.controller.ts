import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Query,
  UsePipes,
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { PERMISSIONS, SupportedLanguages } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Validate } from "nestjs-typebox";

import {
  baseResponse,
  BaseResponse,
  nullResponse,
  PaginatedResponse,
  UUIDSchema,
  type UUIDType,
} from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { CourseService } from "src/courses/course.service";
import {
  courseEnrollmentMessageResponseSchema,
  enrolledCourseGroupsPayload,
  EnrolledCourseGroupsPayload,
  type CourseEnrollmentMessageResponse,
} from "src/courses/schemas/course.schema";
import { SortEnrolledStudentsOptions } from "src/courses/schemas/courseQuery";
import {
  CreateCoursesEnrollment,
  createCoursesEnrollmentSchema,
} from "src/courses/schemas/createCoursesEnrollment";
import { studentsWithEnrolmentValidation } from "src/courses/validations/validations";
import { GroupsFilterSchema } from "src/group/group.types";

import type { EnrolledStudentFilterSchema } from "src/courses/schemas/courseQuery";
import type { EnrolledStudent } from "src/courses/schemas/enrolledStudent.schema";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseEnrollmentController {
  constructor(private readonly courseService: CourseService) {}

  @RequirePermission(PERMISSIONS.COURSE_ENROLLMENT)
  @Get(":courseId/students")
  @Validate(studentsWithEnrolmentValidation)
  @ApiOperation({ operationId: "CourseController_getStudentsWithEnrollmentDate" })
  async getStudentsWithEnrollmentDate(
    @Param("courseId") courseId: UUIDType,
    @Query("keyword") keyword: string,
    @Query("sort") sort: SortEnrolledStudentsOptions,
    @Query("groups") groups: GroupsFilterSchema,
    @Query("language") language: SupportedLanguages,
    @Query("page") page: number,
    @Query("perPage") perPage: number,
  ): Promise<PaginatedResponse<EnrolledStudent[]>> {
    const filters: EnrolledStudentFilterSchema = {
      keyword,
      sort,
      groups,
    };

    const query = { courseId, filters, language, page, perPage };

    const enrolledStudents = await this.courseService.getStudentsWithEnrollmentDate(query);

    return new PaginatedResponse(enrolledStudents);
  }

  @Post("enroll-course")
  @RequirePermission(PERMISSIONS.COURSE_ENROLLMENT, PERMISSIONS.LEARNING_PROGRESS_UPDATE)
  @Validate({
    request: [{ type: "query", name: "id", schema: UUIDSchema }],
    response: baseResponse(courseEnrollmentMessageResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_enrollCourse" })
  async enrollCourse(
    @Query("id") id: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
    @Headers("x-test-key") testKey: string,
  ): Promise<BaseResponse<CourseEnrollmentMessageResponse>> {
    await this.courseService.enrollCourse(id, currentUser.userId, testKey, undefined, currentUser);

    return new BaseResponse({ message: "Course enrolled successfully" });
  }

  @Post("/:courseId/enroll-courses")
  @RequirePermission(PERMISSIONS.COURSE_ENROLLMENT)
  @Validate({
    request: [
      {
        type: "param",
        name: "courseId",
        schema: UUIDSchema,
      },
      {
        type: "body",
        schema: createCoursesEnrollmentSchema,
      },
    ],
    response: baseResponse(courseEnrollmentMessageResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_enrollCourses" })
  async enrollCourses(
    @Param("courseId") courseId: UUIDType,
    @Body() body: CreateCoursesEnrollment,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseEnrollmentMessageResponse>> {
    await this.courseService.enrollCourses(courseId, body, currentUser);

    return new BaseResponse({ message: "Courses enrolled successfully" });
  }

  @Post("/:courseId/enroll-groups-to-course")
  @RequirePermission(PERMISSIONS.COURSE_ENROLLMENT)
  @Validate({
    request: [
      {
        type: "param",
        name: "courseId",
        schema: UUIDSchema,
      },
      {
        type: "body",
        schema: enrolledCourseGroupsPayload,
      },
    ],
    response: baseResponse(courseEnrollmentMessageResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_enrollGroupsToCourse" })
  async enrollGroupsToCourse(
    @Param("courseId") courseId: UUIDType,
    @Body() body: EnrolledCourseGroupsPayload,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseEnrollmentMessageResponse>> {
    await this.courseService.enrollGroupsToCourse(courseId, body.groups, currentUser);

    return new BaseResponse({ message: "Pomyślnie zapisano grupy na kurs" });
  }

  @Delete("/:courseId/unenroll-groups-from-course")
  @RequirePermission(PERMISSIONS.COURSE_ENROLLMENT)
  @Validate({
    request: [
      {
        type: "param",
        name: "courseId",
        schema: UUIDSchema,
      },
      {
        type: "body",
        schema: Type.Object({ groupIds: Type.Array(UUIDSchema) }),
      },
    ],
    response: baseResponse(courseEnrollmentMessageResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_unenrollGroupsFromCourse" })
  async unenrollGroupsFromCourse(
    @Param("courseId") courseId: UUIDType,
    @Body() body: { groupIds: UUIDType[] } = { groupIds: [] },
  ): Promise<BaseResponse<CourseEnrollmentMessageResponse>> {
    await this.courseService.unenrollGroupsFromCourse(courseId, body.groupIds);

    return new BaseResponse({
      message: "adminCourseView.enrolled.toast.groupsUnenrolledSuccessfully",
    });
  }

  @Delete("unenroll-course")
  @RequirePermission(PERMISSIONS.COURSE_ENROLLMENT)
  @Validate({
    response: nullResponse(),
    request: [
      { type: "query", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "userIds", schema: Type.Array(UUIDSchema) },
    ],
  })
  @ApiOperation({ operationId: "CourseController_unenrollCourses" })
  async unenrollCourses(
    @Query("courseId") courseId: UUIDType,
    @Query("userIds") userIds: UUIDType[],
  ): Promise<null> {
    await this.courseService.unenrollCourse(courseId, userIds);

    return null;
  }
}
