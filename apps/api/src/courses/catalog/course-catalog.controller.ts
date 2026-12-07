import { Controller, Get, Query, UsePipes } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import {
  COURSE_ARCHIVED_QUERY_VALUES,
  PERMISSIONS,
  SupportedLanguages,
  type CourseArchivedQueryValue,
} from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Validate } from "nestjs-typebox";
import { match } from "ts-pattern";

import {
  baseResponse,
  BaseResponse,
  paginatedResponse,
  PaginatedResponse,
  UUIDSchema,
  type UUIDType,
} from "src/common";
import { Public } from "src/common/decorators/public.decorator";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { CourseService } from "src/courses/course.service";
import {
  allCoursesForContentCreatorSchema,
  allStudentCoursesSchema,
  supportedLanguagesSchema,
  publishedCourseLookupResponseSchema,
} from "src/courses/schemas/course.schema";
import {
  COURSE_ENROLLMENT_SCOPES,
  CourseEnrollmentScope,
  SortCourseFieldsOptions,
  CoursesStatusOptions,
} from "src/courses/schemas/courseQuery";
import {
  allCoursesValidation,
  availableCourseCategoriesValidation,
  coursesValidation,
  studentCoursesValidation,
} from "src/courses/validations/validations";

import type { AllCategoriesResponse } from "src/category/schemas/category.schema";
import type {
  AllCoursesForContentCreatorResponse,
  AllCoursesResponse,
  AllStudentCoursesResponse,
  PublishedCourseLookupResponse,
} from "src/courses/schemas/course.schema";
import type { CoursesFilterSchema } from "src/courses/schemas/courseQuery";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseCatalogController {
  constructor(private readonly courseService: CourseService) {}

  @Get("all")
  @RequirePermission(
    PERMISSIONS.COURSE_READ_MANAGEABLE,
    PERMISSIONS.MANAGED_GROUP_RESULTS_READ,
    PERMISSIONS.COURSE_READ_ASSIGNED,
  )
  @Validate(allCoursesValidation)
  @ApiOperation({ operationId: "CourseController_getAllCourses" })
  async getAllCourses(
    @Query("title") title: string,
    @Query("description") description: string,
    @Query("category") category: string,
    @Query("author") author: string,
    @Query("creationDateRange") creationDateRange: string[],
    @Query("status") status: CoursesStatusOptions,
    @Query("isArchived") isArchived: CourseArchivedQueryValue | undefined,
    @Query("sort") sort: SortCourseFieldsOptions,
    @Query("page") page: number,
    @Query("perPage") perPage: number,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<PaginatedResponse<AllCoursesResponse>> {
    const [creationDateRangeStart, creationDateRangeEnd] = creationDateRange || [];
    const filters: CoursesFilterSchema = {
      title,
      description,
      category,
      author,
      status,
      isArchived: match(isArchived)
        .with(COURSE_ARCHIVED_QUERY_VALUES.TRUE, () => true)
        .with(COURSE_ARCHIVED_QUERY_VALUES.FALSE, () => false)
        .otherwise(() => undefined),
      creationDateRange:
        creationDateRangeStart && creationDateRangeEnd
          ? [creationDateRangeStart, creationDateRangeEnd]
          : undefined,
    };

    const query = {
      filters,
      page,
      perPage,
      sort,
      currentUserId: currentUser.userId,
      currentUserPermissions: currentUser.permissions,
      currentUser,
      includeArchived: isArchived === COURSE_ARCHIVED_QUERY_VALUES.ALL,
      language,
    };

    const data = await this.courseService.getAllCourses(query);

    return new PaginatedResponse(data);
  }

  @Get("published-lookup")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [
      { type: "query", name: "title", schema: Type.Optional(Type.String()) },
      { type: "query", name: "page", schema: Type.Optional(Type.Number()) },
      { type: "query", name: "perPage", schema: Type.Optional(Type.Number()) },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: paginatedResponse(publishedCourseLookupResponseSchema),
  })
  @ApiOperation({ operationId: "CourseController_getPublishedCourseLookup" })
  async getPublishedCourseLookup(
    @Query("title") title: string,
    @Query("page") page: number,
    @Query("perPage") perPage: number,
    @Query("language") language: SupportedLanguages,
  ): Promise<PaginatedResponse<PublishedCourseLookupResponse>> {
    const data = await this.courseService.getPublishedCourseLookup({
      title,
      page,
      perPage,
      language,
    });

    return new PaginatedResponse(data);
  }

  @Get("get-student-courses")
  @RequirePermission(PERMISSIONS.COURSE_READ_ASSIGNED)
  @Validate(studentCoursesValidation)
  @ApiOperation({ operationId: "CourseController_getStudentCourses" })
  async getStudentCourses(
    @Query("title") title: string,
    @Query("description") description: string,
    @Query("category") category: string,
    @Query("author") author: string,
    @Query("creationDateRange[0]") creationDateRangeStart: string,
    @Query("creationDateRange[1]") creationDateRangeEnd: string,
    @Query("page") page: number,
    @Query("perPage") perPage: number,
    @Query("sort") sort: SortCourseFieldsOptions,
    @Query("language") language: SupportedLanguages,
    @CurrentUser("userId") currentUserId: UUIDType,
  ): Promise<PaginatedResponse<AllStudentCoursesResponse>> {
    const filters: CoursesFilterSchema = {
      title,
      description,
      category,
      author,
      creationDateRange:
        creationDateRangeStart && creationDateRangeEnd
          ? [creationDateRangeStart, creationDateRangeEnd]
          : undefined,
    };
    const query = { filters, page, perPage, sort, language };

    const data = await this.courseService.getCoursesForUser(query, currentUserId);

    return new PaginatedResponse(data);
  }

  @Get("available-courses")
  @Validate(coursesValidation)
  @Public()
  @ApiOperation({ operationId: "CourseController_getAvailableCourses" })
  async getAvailableCourses(
    @Query("title") title: string,
    @Query("description") description: string,
    @Query("category") category: string,
    @Query("author") author: string,
    @Query("creationDateRange[0]") creationDateRangeStart: string,
    @Query("creationDateRange[1]") creationDateRangeEnd: string,
    @Query("page") page: number,
    @Query("perPage") perPage: number,
    @Query("sort") sort: SortCourseFieldsOptions,
    @Query("excludeCourseId") excludeCourseId: UUIDType,
    @Query("language") language: SupportedLanguages,
    @CurrentUser("userId") currentUserId?: UUIDType,
  ): Promise<PaginatedResponse<AllStudentCoursesResponse>> {
    const filters: CoursesFilterSchema = {
      title,
      description,
      category,
      author,
      creationDateRange:
        creationDateRangeStart && creationDateRangeEnd
          ? [creationDateRangeStart, creationDateRangeEnd]
          : undefined,
    };
    const query = { filters, page, perPage, sort, excludeCourseId, language };

    const data = await this.courseService.getAvailableCourses(query, currentUserId);

    return new PaginatedResponse(data);
  }

  @Get("available-categories")
  @Validate(availableCourseCategoriesValidation)
  @Public()
  @ApiOperation({ operationId: "CourseController_getAvailableCourseCategories" })
  async getAvailableCourseCategories(
    @Query("title") title: string,
    @Query("description") description: string,
    @Query("category") category: string,
    @Query("author") author: string,
    @Query("creationDateRange[0]") creationDateRangeStart: string,
    @Query("creationDateRange[1]") creationDateRangeEnd: string,
    @Query("page") page: number,
    @Query("perPage") perPage: number,
    @Query("sort") sort: SortCourseFieldsOptions,
    @Query("excludeCourseId") excludeCourseId: UUIDType,
    @Query("language") language: SupportedLanguages,
    @CurrentUser("userId") currentUserId?: UUIDType,
  ): Promise<PaginatedResponse<AllCategoriesResponse>> {
    const filters: CoursesFilterSchema = {
      title,
      description,
      category,
      author,
      creationDateRange:
        creationDateRangeStart && creationDateRangeEnd
          ? [creationDateRangeStart, creationDateRangeEnd]
          : undefined,
    };
    const query = { filters, page, perPage, sort, excludeCourseId, language };

    const data = await this.courseService.getAvailableCourseCategories(query, currentUserId);

    return new PaginatedResponse(data);
  }

  @Get("top-courses")
  @Validate({
    request: [
      { type: "query", name: "limit", schema: Type.Optional(Type.Number()) },
      { type: "query", name: "days", schema: Type.Optional(Type.Number()) },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(allStudentCoursesSchema),
  })
  @Public()
  @ApiOperation({ operationId: "CourseController_getTopCourses" })
  async getTopCourses(
    @Query("limit") limit: number,
    @Query("days") days: number,
    @Query("language") language: SupportedLanguages,
    @CurrentUser("userId") currentUserId?: UUIDType,
  ): Promise<BaseResponse<AllStudentCoursesResponse>> {
    const data = await this.courseService.getTopCourses({ limit, days, language }, currentUserId);

    return new BaseResponse(data);
  }

  @Public()
  @Get("content-creator-courses")
  @Validate({
    request: [
      { type: "query", name: "authorId", schema: UUIDSchema, required: true },
      {
        type: "query",
        name: "scope",
        schema: Type.Enum(COURSE_ENROLLMENT_SCOPES),
      },
      { type: "query", name: "excludeCourseId", schema: UUIDSchema },
      { type: "query", name: "title", schema: Type.String() },
      { type: "query", name: "description", schema: Type.String() },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(allCoursesForContentCreatorSchema),
  })
  @ApiOperation({ operationId: "CourseController_getContentCreatorCourses" })
  async getContentCreatorCourses(
    @Query("authorId") authorId: UUIDType,
    @Query("scope") scope: CourseEnrollmentScope = COURSE_ENROLLMENT_SCOPES.ALL,
    @Query("excludeCourseId") excludeCourseId: UUIDType,
    @Query("title") title: string,
    @Query("description") description: string,
    @Query("language") language: SupportedLanguages,
    @CurrentUser("userId") currentUserId: UUIDType,
  ): Promise<BaseResponse<AllCoursesForContentCreatorResponse>> {
    const query = {
      authorId,
      currentUserId,
      excludeCourseId,
      scope,
      title,
      description,
      language,
    };

    return new BaseResponse(await this.courseService.getContentCreatorCourses(query));
  }
}
