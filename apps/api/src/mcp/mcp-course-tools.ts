import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { COURSE_STATUSES, ENTITY_TYPES, PERMISSIONS } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";

import { courses as courseRows, groupCourses, groups as groupRows } from "src/storage/schema";

import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";

export function registerMcpCourseTools(
  server: McpServer,
  {
    courseService,
    courseTranslationService,
    db,
    getRevision,
    run,
    withExpectedRevision,
  }: McpToolRegistrationContext,
): void {
  server.registerTool(
    "list_courses",
    {
      description:
        "List manageable courses by language, optional title query and status. Pages start at 1; pageSize accepts 1–50 courses and defaults to 20. Returns compact titles, statuses, and IDs.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listCoursesInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ language, query, status, page, pageSize }) =>
      run([PERMISSIONS.COURSE_READ_MANAGEABLE], async (user) => {
        const result = await courseService.getAllCourses({
          filters: { title: query, status },
          page: page ?? 1,
          perPage: pageSize ?? 20,
          currentUserId: user.userId,
          currentUserPermissions: user.permissions,
          language,
        });

        return {
          courses: result.data.map((course) => ({
            id: course.id,
            title: course.title,
            status: course.status,
            chapterCount: course.courseChapterCount,
          })),
          pagination: result.pagination,
        };
      }),
  );

  server.registerTool(
    "get_course",
    {
      description: "Read authoring details for one course you can edit.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getCourseInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, language }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        return {
          id: course.id,
          title: course.title,
          description: course.description,
          status: course.status,
          categoryId: course.categoryId,
          baseLanguage: course.baseLanguage,
          availableLocales: course.availableLocales,
          chapterCount: course.courseChapterCount,
          priceInCents: course.priceInCents,
          currency: course.currency,
          hasCertificate: course.hasCertificate,
          revision: await getRevision(ENTITY_TYPES.COURSE, courseId),
        };
      }),
  );

  server.registerTool(
    "get_course_settings",
    {
      description: "Read the editable behavior settings of a course you can manage.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getCourseSettingsInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, language }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await courseService.getBetaCourseById(courseId, language, user);
        return {
          courseId,
          settings: await courseService.getCourseSettings(courseId),
          revision: await getRevision(ENTITY_TYPES.COURSE, courseId),
        };
      }),
  );

  server.registerTool(
    "list_course_group_deadlines",
    {
      description:
        "List groups assigned to a course, their mandatory setting, and their current deadline. Deadlines belong to group assignments, not the course itself. Requires course enrollment permission.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listCourseGroupDeadlinesInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, language }) =>
      run([PERMISSIONS.COURSE_ENROLLMENT], async () => {
        const [course] = await db
          .select({ id: courseRows.id })
          .from(courseRows)
          .where(eq(courseRows.id, courseId))
          .limit(1);
        if (!course) throw new NotFoundException("Course not found");
        const assignments = await db
          .select({
            groupId: groupCourses.groupId,
            groupName: sql<string>`COALESCE(${groupRows.name}->>${language}::text, ${groupRows.name}->>${groupRows.baseLanguage}::text, '')`,
            isMandatory: groupCourses.isMandatory,
            dueDate: groupCourses.dueDate,
          })
          .from(groupCourses)
          .innerJoin(groupRows, eq(groupRows.id, groupCourses.groupId))
          .where(eq(groupCourses.courseId, courseId));
        return {
          courseId,
          groups: assignments.map((assignment) => ({
            ...assignment,
            dueDate: assignment.dueDate?.toISOString() ?? null,
          })),
        };
      }),
  );

  server.registerTool(
    "set_course_group_deadline",
    {
      description:
        "Set or clear the deadline for one group already assigned to a course. dueDate is an ISO 8601 timestamp with timezone; null clears it. Preserves the assignment's mandatory setting. Uses Mentingo's normal group enrollment flow, including calendar events.",
      inputSchema: asMcpInputSchema(McpToolSchemas.setCourseGroupDeadlineInputSchema),
    },
    async ({ courseId, groupId, dueDate }) =>
      run([PERMISSIONS.COURSE_ENROLLMENT], async (user) => {
        const [assignment] = await db
          .select({ isMandatory: groupCourses.isMandatory })
          .from(groupCourses)
          .where(and(eq(groupCourses.courseId, courseId), eq(groupCourses.groupId, groupId)))
          .limit(1);
        if (!assignment) throw new NotFoundException("Group is not assigned to this course");
        await courseService.enrollGroupsToCourse(
          courseId,
          [{ id: groupId, isMandatory: assignment.isMandatory, dueDate }],
          user,
        );
        return { courseId, groupId, isMandatory: assignment.isMandatory, dueDate };
      }),
  );

  server.registerTool(
    "list_course_languages",
    {
      description: "List the base and available languages of an editable course.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listCourseLanguagesInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, language }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        return {
          courseId,
          baseLanguage: course.baseLanguage,
          availableLocales: course.availableLocales,
        };
      }),
  );

  server.registerTool(
    "set_course_status",
    {
      description:
        "Change course publication status after checking its current revision. Publishing requires explicit confirmation.",
      inputSchema: asMcpInputSchema(McpToolSchemas.setCourseStatusInputSchema),
    },
    async ({ courseId, language, status, expectedRevision, confirmPublish }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await courseService.getBetaCourseById(courseId, language, user);
        if (status === COURSE_STATUSES.PUBLISHED && confirmPublish !== true)
          throw new ForbiddenException("Publishing requires confirmation");
        await withExpectedRevision(ENTITY_TYPES.COURSE, courseId, expectedRevision, async () => {
          await courseService.updateCourse(courseId, { language, status }, user, false);
        });
        return {
          courseId,
          status,
          revision: await getRevision(ENTITY_TYPES.COURSE, courseId),
        };
      }),
  );

  server.registerTool(
    "delete_course",
    {
      description:
        "Permanently delete an eligible course only after confirming its exact title and revision.",
      inputSchema: asMcpInputSchema(McpToolSchemas.deleteCourseInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ courseId, language, expectedRevision, confirmTitle }) =>
      run([PERMISSIONS.COURSE_DELETE], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        if (course.title !== confirmTitle)
          throw new ForbiddenException("Course title confirmation does not match");
        await withExpectedRevision(ENTITY_TYPES.COURSE, courseId, expectedRevision, () =>
          courseService.deleteCourse(courseId, user),
        );
        return { deletedId: courseId };
      }),
  );

  server.registerTool(
    "set_course_certificate_enabled",
    {
      description: "Enable or disable certificates for an editable course.",
      inputSchema: asMcpInputSchema(McpToolSchemas.setCourseCertificateEnabledInputSchema),
    },
    async ({ courseId, language, enabled, expectedRevision }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await courseService.getBetaCourseById(courseId, language, user);
        await withExpectedRevision(ENTITY_TYPES.COURSE, courseId, expectedRevision, () =>
          courseService.updateHasCertificate(courseId, enabled, user),
        );
        return {
          courseId,
          enabled,
          revision: await getRevision(ENTITY_TYPES.COURSE, courseId),
        };
      }),
  );

  server.registerTool(
    "set_course_pricing",
    {
      description: "Set course price and currency using the native billing rules.",
      inputSchema: asMcpInputSchema(McpToolSchemas.setCoursePricingInputSchema),
    },
    async ({ courseId, language, priceInCents, currency, expectedRevision }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await courseService.getBetaCourseById(courseId, language, user);
        await withExpectedRevision(ENTITY_TYPES.COURSE, courseId, expectedRevision, () =>
          courseService.updateCourse(
            courseId,
            { language, priceInCents, currency: currency.toLowerCase() },
            user,
            false,
          ),
        );
        const course = await courseService.getBetaCourseById(courseId, language, user);
        return {
          courseId,
          priceInCents: course.priceInCents,
          currency: course.currency,
          revision: await getRevision(ENTITY_TYPES.COURSE, courseId),
        };
      }),
  );

  server.registerTool(
    "update_course_media",
    {
      description:
        "Position the existing course thumbnail. File bytes use the existing authenticated upload API.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateCourseMediaInputSchema),
    },
    async ({ courseId, language, thumbnailPositionY, expectedRevision }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await courseService.getBetaCourseById(courseId, language, user);
        await withExpectedRevision(ENTITY_TYPES.COURSE, courseId, expectedRevision, () =>
          courseService.updateCourseMedia(courseId, { language, thumbnailPositionY }, user),
        );
        return {
          courseId,
          thumbnailPositionY,
          revision: await getRevision(ENTITY_TYPES.COURSE, courseId),
        };
      }),
  );

  server.registerTool(
    "create_course",
    {
      description: "Create a course with fields accepted by the native course creation API.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createCourseInputSchema),
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async ({ idempotencyKey: _idempotencyKey, confirmPublish, ...body }) =>
      run([PERMISSIONS.COURSE_CREATE], async (user) => {
        if (body.status === COURSE_STATUSES.PUBLISHED && confirmPublish !== true)
          throw new ForbiddenException("Publishing requires confirmation");
        const result = await courseService.createCourse(body, user, false);
        return { id: result.id, status: result.status };
      }),
  );

  server.registerTool(
    "update_course",
    {
      description: "Update a course using fields accepted by the native course update API.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateCourseInputSchema),
    },
    async ({ courseId, expectedRevision, confirmPublish, ...body }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        if (Object.keys(body).every((key) => key === "language"))
          throw new ForbiddenException("No changes supplied");
        if (body.status === COURSE_STATUSES.PUBLISHED && confirmPublish !== true)
          throw new ForbiddenException("Publishing requires confirmation");
        await courseService.getBetaCourseById(courseId, body.language, user);
        await withExpectedRevision(ENTITY_TYPES.COURSE, courseId, expectedRevision, () =>
          courseService.updateCourse(courseId, body, user, false),
        );
        return {
          id: courseId,
          language: body.language,
          revision: await getRevision(ENTITY_TYPES.COURSE, courseId),
        };
      }),
  );

  server.registerTool(
    "update_course_settings",
    {
      description: "Set supported course behavior and certificate settings.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateCourseSettingsInputSchema),
    },
    async ({
      courseId,
      language,
      lessonSequenceEnabled,
      quizFeedbackEnabled,
      videoCompletionTrackingEnabled,
      certificateFontColor,
      certificateValidity,
      applyValidityToExistingCertificates,
      removeCertificateSignature,
      expectedRevision,
    }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        if (
          [
            lessonSequenceEnabled,
            quizFeedbackEnabled,
            videoCompletionTrackingEnabled,
            certificateFontColor,
            certificateValidity,
            applyValidityToExistingCertificates,
            removeCertificateSignature,
          ].every((value) => value === undefined)
        )
          throw new ForbiddenException("No settings supplied");
        await courseService.getBetaCourseById(courseId, language, user);
        const settings = await withExpectedRevision(
          ENTITY_TYPES.COURSE,
          courseId,
          expectedRevision,
          () =>
            courseService.updateCourseSettings(
              courseId,
              {
                lessonSequenceEnabled,
                quizFeedbackEnabled,
                videoCompletionTrackingEnabled,
                certificateFontColor,
                certificateValidity,
                applyValidityToExistingCertificates,
                removeCertificateSignature,
              },
              user,
            ),
        );
        return {
          courseId,
          settings: {
            lessonSequenceEnabled: settings.settings.lessonSequenceEnabled,
            quizFeedbackEnabled: settings.settings.quizFeedbackEnabled,
            videoCompletionTrackingEnabled: settings.settings.videoCompletionTrackingEnabled,
            certificateFontColor: settings.settings.certificateFontColor,
            certificateValidity: settings.settings.certificateValidity,
            certificateSignature: settings.settings.certificateSignature,
          },
          revision: await getRevision(ENTITY_TYPES.COURSE, courseId),
        };
      }),
  );

  server.registerTool(
    "add_course_language",
    {
      description: "Add a supported translation language to a course you can edit.",
      inputSchema: asMcpInputSchema(McpToolSchemas.addCourseLanguageInputSchema),
    },
    async ({ courseId, language }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await courseTranslationService.createLanguage(courseId, language, user);
        return { courseId, addedLanguage: language };
      }),
  );

  server.registerTool(
    "remove_course_language",
    {
      description: "Remove a non-base course translation after confirming the language code.",
      inputSchema: asMcpInputSchema(McpToolSchemas.removeCourseLanguageInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ courseId, language, confirmLanguage }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        if (language !== confirmLanguage)
          throw new ForbiddenException("Language confirmation does not match");
        await courseService.deleteLanguage(courseId, language, user);
        return { courseId, removedLanguage: language };
      }),
  );
}
