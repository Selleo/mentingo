import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { ENTITY_TYPES, PERMISSIONS } from "@repo/shared";

import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";

export function registerMcpChapterTools(
  server: McpServer,
  {
    chapterService,
    courseService,
    getRevision,
    run,
    withExpectedRevision,
  }: McpToolRegistrationContext,
): void {
  server.registerTool(
    "list_chapters",
    {
      description: "List chapters of a course you can edit, in display order.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listChaptersInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, language }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        return {
          courseId,
          chapters: await Promise.all(
            course.chapters.map(async (chapter) => ({
              id: chapter.id,
              title: chapter.title,
              displayOrder: chapter.displayOrder,
              lessonCount: chapter.lessonCount,
              revision: await getRevision(ENTITY_TYPES.CHAPTER, chapter.id),
            })),
          ),
        };
      }),
  );

  server.registerTool(
    "get_chapter",
    {
      description: "Read an editable chapter and its ordered lessons.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getChapterInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, chapterId, language }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        const chapter = course.chapters.find((item) => item.id === chapterId);
        if (!chapter) throw new NotFoundException("Chapter is outside this course");
        return {
          id: chapter.id,
          courseId,
          title: chapter.title,
          displayOrder: chapter.displayOrder,
          revision: await getRevision(ENTITY_TYPES.CHAPTER, chapterId),
          lessons: (chapter.lessons ?? []).map((lesson) => ({
            id: lesson.id,
            title: lesson.title,
            type: lesson.type,
            displayOrder: lesson.displayOrder,
          })),
        };
      }),
  );

  server.registerTool(
    "create_chapter",
    {
      description: "Create a chapter in a course you can edit.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createChapterInputSchema),
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async ({ courseId, title }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const result = await chapterService.createChapterForCourse({ courseId, title }, user);
        return { id: result.id, courseId };
      }),
  );

  server.registerTool(
    "update_chapter",
    {
      description: "Update a chapter title in an available course language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateChapterInputSchema),
    },
    async ({ courseId, chapterId, language, title, expectedRevision }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        if (!course.chapters.some((chapter) => chapter.id === chapterId))
          throw new ForbiddenException("Chapter is outside this course");
        await withExpectedRevision(ENTITY_TYPES.CHAPTER, chapterId, expectedRevision, () =>
          chapterService.updateChapter(chapterId, { language, title }, user),
        );
        return {
          id: chapterId,
          courseId,
          language,
          title,
          revision: await getRevision(ENTITY_TYPES.CHAPTER, chapterId),
        };
      }),
  );

  server.registerTool(
    "reorder_chapter",
    {
      description: "Move a chapter to a one-based display position within its course.",
      inputSchema: asMcpInputSchema(McpToolSchemas.reorderChapterInputSchema),
    },
    async ({ courseId, chapterId, language, displayOrder, expectedRevision }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        if (!course.chapters.some((chapter) => chapter.id === chapterId))
          throw new NotFoundException("Chapter is outside this course");
        if (displayOrder > course.chapters.length)
          throw new ForbiddenException("Chapter position is outside this course");
        await withExpectedRevision(ENTITY_TYPES.CHAPTER, chapterId, expectedRevision, () =>
          chapterService.updateChapterDisplayOrder({
            chapterId,
            displayOrder,
            currentUser: user,
          }),
        );
        const updated = await courseService.getBetaCourseById(courseId, language, user);
        return {
          courseId,
          chapterIds: updated.chapters.map((chapter) => chapter.id),
          revision: await getRevision(ENTITY_TYPES.CHAPTER, chapterId),
        };
      }),
  );

  server.registerTool(
    "delete_chapter",
    {
      description:
        "Delete a chapter and its lessons after confirming the exact title, lesson IDs, and revision.",
      inputSchema: asMcpInputSchema(McpToolSchemas.deleteChapterInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ courseId, chapterId, language, expectedRevision, confirmTitle, confirmLessonIds }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        const chapter = course.chapters.find((item) => item.id === chapterId);
        if (!chapter || chapter.title !== confirmTitle)
          throw new ForbiddenException("Chapter title confirmation does not match");
        const lessonIds = (chapter.lessons ?? []).map((lesson) => lesson.id).sort();
        if (JSON.stringify(lessonIds) !== JSON.stringify([...confirmLessonIds].sort()))
          throw new ForbiddenException("Affected lesson IDs confirmation does not match");
        await withExpectedRevision(ENTITY_TYPES.CHAPTER, chapterId, expectedRevision, () =>
          chapterService.removeChapter(chapterId, user),
        );
        return { deletedId: chapterId, affectedLessonIds: lessonIds };
      }),
  );
}
