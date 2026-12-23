import { Controller, Get, Param, Query, UsePipes } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { PERMISSIONS, SupportedLanguages } from "@repo/shared";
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
import { SanitizeRichTextPipe } from "src/common/pipes/sanitize-rich-text.pipe";
import { CurrentUserType } from "src/common/types/current-user.type";
import { CourseService } from "src/courses/course.service";
import {
  allStudentAiMentorResultsSchema,
  allStudentCourseProgressionSchema,
  allStudentQuizResultsSchema,
  courseAverageQuizScoresSchema,
  getCourseStatisticsSchema,
  supportedLanguagesSchema,
} from "src/courses/schemas/course.schema";
import {
  sortCourseStudentProgressionOptions,
  SortCourseStudentProgressionOptions,
  sortCourseStudentQuizResultsOptions,
  SortCourseStudentQuizResultsOptions,
  sortCourseStudentAiMentorResultsOptions,
  SortCourseStudentAiMentorResultsOptions,
} from "src/courses/schemas/courseQuery";
import {
  courseStatisticsVersionsSchema,
  learnerCourseVersionHistorySchema,
  type CourseStatisticsVersion,
  type LearnerCourseVersionHistory,
} from "src/courses/schemas/courseVersionStatistics.schema";
import { CourseStatisticsService } from "src/courses/statistics/course-statistics.service";
import {
  LearningTimeService,
  learningTimeStatisticsFilterOptionsSchema,
  learningTimeStatisticsSchema,
  learningTimeStatisticsSortOptions,
  LearningTimeStatisticsSortOptions,
} from "src/learning-time";

import type {
  AllStudentAiMentorResultsResponse,
  AllStudentCourseProgressionResponse,
  AllStudentQuizResultsResponse,
  CourseStatisticsResponse,
} from "src/courses/schemas/course.schema";

@UsePipes(SanitizeRichTextPipe)
@Controller("course")
export class CourseStatisticsController {
  constructor(
    private readonly courseService: CourseService,
    private readonly courseStatisticsService: CourseStatisticsService,
    private readonly learningTimeService: LearningTimeService,
  ) {}

  @Get(":courseId/statistics/versions")
  @RequirePermission(PERMISSIONS.COURSE_STATISTICS, PERMISSIONS.MANAGED_GROUP_RESULTS_READ)
  @Validate({
    request: [{ type: "param", name: "courseId", schema: UUIDSchema }],
    response: baseResponse(courseStatisticsVersionsSchema),
  })
  async getCourseStatisticsVersions(
    @Param("courseId") courseId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseStatisticsVersion[]>> {
    await this.courseService.assertCanViewCourseStatistics(courseId, currentUser);

    return new BaseResponse(await this.courseStatisticsService.getPublishedVersions(courseId));
  }

  @Get(":courseId/statistics/students/:studentId/version-history")
  @RequirePermission(PERMISSIONS.COURSE_STATISTICS, PERMISSIONS.MANAGED_GROUP_RESULTS_READ)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "param", name: "studentId", schema: UUIDSchema },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(learnerCourseVersionHistorySchema),
  })
  async getLearnerCourseVersionHistory(
    @Param("courseId") courseId: UUIDType,
    @Param("studentId") studentId: UUIDType,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<LearnerCourseVersionHistory>> {
    await this.courseService.assertCanViewCourseStatistics(courseId, currentUser);

    return new BaseResponse(
      await this.courseStatisticsService.getLearnerVersionHistory(
        courseId,
        studentId,
        language,
        currentUser,
      ),
    );
  }

  @Get(":courseId/statistics")
  @RequirePermission(PERMISSIONS.COURSE_STATISTICS, PERMISSIONS.MANAGED_GROUP_RESULTS_READ)
  @Validate({
    response: baseResponse(getCourseStatisticsSchema),
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "groupId", schema: UUIDSchema },
    ],
  })
  @ApiOperation({ operationId: "CourseController_getCourseStatistics" })
  async getCourseStatistics(
    @Param("courseId") courseId: UUIDType,
    @Query("groupId") groupId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CourseStatisticsResponse>> {
    await this.courseService.assertCanViewCourseStatistics(courseId, currentUser);
    const query = { groupId };

    const data = await this.courseService.getCourseStatistics(courseId, query, currentUser);

    return new BaseResponse(data);
  }

  @Get(":courseId/statistics/learning-time")
  @RequirePermission(PERMISSIONS.COURSE_STATISTICS, PERMISSIONS.MANAGED_GROUP_RESULTS_READ)
  @Validate({
    response: paginatedResponse(learningTimeStatisticsSchema),
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "userId", schema: UUIDSchema },
      { type: "query", name: "groupId", schema: UUIDSchema },
      { type: "query", name: "search", schema: Type.String() },
      { type: "query", name: "page", schema: Type.Number() },
      { type: "query", name: "perPage", schema: Type.Number() },
      { type: "query", name: "sort", schema: learningTimeStatisticsSortOptions },
    ],
  })
  @ApiOperation({ operationId: "CourseController_getCourseLearningTimeStatistics" })
  async getCourseLearningTimeStatistics(
    @Param("courseId") courseId: UUIDType,
    @Query("userId") userId: UUIDType,
    @Query("groupId") groupId: UUIDType,
    @Query("search") searchQuery: string,
    @Query("page") page: number,
    @Query("perPage") perPage: number,
    @Query("sort") sort: LearningTimeStatisticsSortOptions,
    @CurrentUser() currentUser: CurrentUserType,
  ) {
    await this.courseService.assertCanViewCourseStatistics(courseId, currentUser);
    const query = { userId, groupId, page, perPage, sort, searchQuery };
    const data = await this.learningTimeService.getLearningTimeStatistics(
      courseId,
      query,
      currentUser,
    );

    return new PaginatedResponse(data);
  }

  @Get(":courseId/statistics/learning-time-filter-options")
  @RequirePermission(PERMISSIONS.COURSE_STATISTICS, PERMISSIONS.MANAGED_GROUP_RESULTS_READ)
  @Validate({
    response: baseResponse(learningTimeStatisticsFilterOptionsSchema),
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "language", schema: Type.Optional(supportedLanguagesSchema) },
    ],
  })
  @ApiOperation({ operationId: "CourseController_getCourseLearningStatisticsFilterOptions" })
  async getCourseLearningStatisticsFilterOptions(
    @Param("courseId") courseId: UUIDType,
    @Query("language") language: SupportedLanguages | undefined,
    @CurrentUser() currentUser: CurrentUserType,
  ) {
    await this.courseService.assertCanViewCourseStatistics(courseId, currentUser);

    const data = await this.learningTimeService.getFilterOptions(courseId, language, currentUser);

    return new BaseResponse(data);
  }

  @Get(":courseId/statistics/average-quiz-score")
  @RequirePermission(PERMISSIONS.COURSE_STATISTICS, PERMISSIONS.MANAGED_GROUP_RESULTS_READ)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "groupId", schema: UUIDSchema },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: baseResponse(courseAverageQuizScoresSchema),
  })
  @ApiOperation({ operationId: "CourseController_getAverageQuizScores" })
  async getAverageQuizScores(
    @Param("courseId") courseId: UUIDType,
    @Query("groupId") groupId: UUIDType,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
  ) {
    await this.courseService.assertCanViewCourseStatistics(courseId, currentUser);
    const query = { groupId };

    const averageQuizScores = await this.courseService.getAverageQuizScoreForCourse(
      courseId,
      query,
      language,
      currentUser,
    );

    return new BaseResponse(averageQuizScores);
  }

  @Get(":courseId/statistics/students-progress")
  @RequirePermission(PERMISSIONS.COURSE_STATISTICS, PERMISSIONS.MANAGED_GROUP_RESULTS_READ)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "page", schema: Type.Number() },
      { type: "query", name: "perPage", schema: Type.Number() },
      { type: "query", name: "search", schema: Type.String() },
      { type: "query", name: "groupId", schema: UUIDSchema },
      {
        type: "query",
        name: "sort",
        schema: sortCourseStudentProgressionOptions,
      },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
      { type: "query", name: "courseVersionId", schema: Type.Optional(UUIDSchema) },
    ],
    response: paginatedResponse(allStudentCourseProgressionSchema),
  })
  @ApiOperation({ operationId: "CourseController_getCourseStudentsProgress" })
  async getCourseStudentsProgress(
    @Param("courseId") courseId: UUIDType,
    @Query("page") page: number,
    @Query("perPage") perPage: number,
    @Query("search") searchQuery: string,
    @Query("groupId") groupId: UUIDType,
    @Query("sort") sort: SortCourseStudentProgressionOptions,
    @Query("language") language: SupportedLanguages,
    @Query("courseVersionId") courseVersionId: UUIDType | undefined,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<PaginatedResponse<AllStudentCourseProgressionResponse>> {
    await this.courseService.assertCanViewCourseStatistics(courseId, currentUser);
    const query = {
      courseId,
      page,
      perPage,
      searchQuery,
      sort,
      language,
      groupId,
      courseVersionId,
    };

    const studentsProgression = await this.courseService.getStudentsProgress(query, currentUser);

    return new PaginatedResponse(studentsProgression);
  }

  @Get(":courseId/statistics/students-quiz-results")
  @RequirePermission(PERMISSIONS.COURSE_STATISTICS, PERMISSIONS.MANAGED_GROUP_RESULTS_READ)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "page", schema: Type.Number() },
      { type: "query", name: "perPage", schema: Type.Number() },
      { type: "query", name: "quizId", schema: Type.String() },
      { type: "query", name: "groupId", schema: UUIDSchema },
      { type: "query", name: "search", schema: Type.String() },
      {
        type: "query",
        name: "sort",
        schema: sortCourseStudentQuizResultsOptions,
      },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: paginatedResponse(allStudentQuizResultsSchema),
  })
  @ApiOperation({ operationId: "CourseController_getCourseStudentsQuizResults" })
  async getCourseStudentsQuizResults(
    @Param("courseId") courseId: UUIDType,
    @Query("page") page: number,
    @Query("perPage") perPage: number,
    @Query("quizId") quizId: string,
    @Query("groupId") groupId: UUIDType,
    @Query("search") searchQuery: string,
    @Query("sort") sort: SortCourseStudentQuizResultsOptions,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<PaginatedResponse<AllStudentQuizResultsResponse>> {
    await this.courseService.assertCanViewCourseStatistics(courseId, currentUser);
    const query = {
      courseId,
      page,
      perPage,
      quizId,
      sort,
      language,
      groupId,
      searchQuery,
    };

    const studentQuizResults = await this.courseService.getStudentsQuizResults(query, currentUser);

    return new PaginatedResponse(studentQuizResults);
  }

  @Get(":courseId/statistics/students-ai-mentor-results")
  @RequirePermission(PERMISSIONS.COURSE_STATISTICS, PERMISSIONS.MANAGED_GROUP_RESULTS_READ)
  @Validate({
    request: [
      { type: "param", name: "courseId", schema: UUIDSchema },
      { type: "query", name: "page", schema: Type.Number() },
      { type: "query", name: "perPage", schema: Type.Number() },
      { type: "query", name: "lessonId", schema: Type.String() },
      { type: "query", name: "groupId", schema: UUIDSchema },
      { type: "query", name: "search", schema: Type.String() },
      {
        type: "query",
        name: "sort",
        schema: sortCourseStudentAiMentorResultsOptions,
      },
      { type: "query", name: "language", schema: supportedLanguagesSchema },
    ],
    response: paginatedResponse(allStudentAiMentorResultsSchema),
  })
  @ApiOperation({ operationId: "CourseController_getCourseStudentsAiMentorResults" })
  async getCourseStudentsAiMentorResults(
    @Param("courseId") courseId: UUIDType,
    @Query("page") page: number,
    @Query("perPage") perPage: number,
    @Query("lessonId") lessonId: string,
    @Query("groupId") groupId: UUIDType,
    @Query("search") searchQuery: string,
    @Query("sort") sort: SortCourseStudentAiMentorResultsOptions,
    @Query("language") language: SupportedLanguages,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<PaginatedResponse<AllStudentAiMentorResultsResponse>> {
    await this.courseService.assertCanViewCourseStatistics(courseId, currentUser);
    const query = {
      courseId,
      page,
      perPage,
      lessonId,
      sort,
      language,
      groupId,
      searchQuery,
    };

    const studentQuizResults = await this.courseService.getStudentsAiMentorResults(
      query,
      currentUser,
    );

    return new PaginatedResponse(studentQuizResults);
  }
}
