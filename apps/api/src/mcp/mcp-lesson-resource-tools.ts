import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { ENTITY_TYPES, LESSON_TYPES, PERMISSIONS } from "@repo/shared";
import { eq, sql } from "drizzle-orm";

import { contentReferencesResource } from "src/resource-library/resource-library.utils";
import { lessons as lessonRows, resources as resourceRows } from "src/storage/schema";

import { renderLessonResourceNode } from "./mcp-content-resource";
import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";

export function registerMcpLessonResourceTools(
  server: McpServer,
  {
    assertLessonInCourse,
    courseService,
    db,
    fileService,
    getRevision,
    lessonService,
    resourceLibraryService,
    run,
    withExpectedRevision,
  }: McpToolRegistrationContext,
): void {
  server.registerTool(
    "list_lesson_resources",
    {
      description: "List safe metadata for resources attached to an editable lesson.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listLessonResourcesInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, chapterId, lessonId, language }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await assertLessonInCourse(courseId, chapterId, lessonId, language, user);
        const resources = await fileService.getResourcesForEntity(
          lessonId,
          ENTITY_TYPES.LESSON,
          undefined,
          language,
        );
        return {
          lessonId,
          resources: resources.map((resource) => ({
            id: resource.id,
            title: resource.title,
            contentType: resource.contentType,
          })),
        };
      }),
  );

  server.registerTool(
    "insert_lesson_resource",
    {
      description:
        "Place a lesson file after request_authoring_upload has uploaded it. Pass the resourceId from the upload HTTP response, the same lessonId used for the grant, and expectedRevision from get_lesson. A fresh upload is not yet attached; this tool writes its Tiptap node and Mentingo attaches it automatically. preview: images, videos, PDFs, presentations. download: PDFs, presentations, documents.",
      inputSchema: asMcpInputSchema(McpToolSchemas.insertLessonResourceInputSchema),
      annotations: { readOnlyHint: false },
    },
    async ({
      courseId,
      chapterId,
      lessonId,
      resourceId,
      language,
      displayMode,
      expectedRevision,
    }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const result = await withExpectedRevision(
          ENTITY_TYPES.LESSON,
          lessonId,
          expectedRevision,
          async () => {
            const course = await courseService.getBetaCourseById(courseId, language, user);
            const lesson = course.chapters
              .find((chapter) => chapter.id === chapterId)
              ?.lessons?.find((item) => item.id === lessonId);
            if (!lesson || lesson.type !== LESSON_TYPES.CONTENT)
              throw new NotFoundException("Content lesson is outside this chapter");
            await resourceLibraryService.getAssetUsages(resourceId, language, user);
            const [resource] = await db
              .select({
                contentType: resourceRows.contentType,
                name: sql<string>`COALESCE(${resourceRows.title}->>${language}::text, ${resourceRows.metadata}->>'originalFilename', 'Attachment')`,
              })
              .from(resourceRows)
              .where(eq(resourceRows.id, resourceId))
              .limit(1);
            if (!resource?.contentType) throw new NotFoundException("Uploaded resource not found");
            const currentContent = lesson.description ?? "";
            if (contentReferencesResource(currentContent, resourceId))
              throw new ConflictException("Resource is already in lesson content");
            const node = renderLessonResourceNode({
              resourceId,
              contentType: resource.contentType,
              name: resource.name || "Attachment",
              displayMode,
            });
            const description = `${currentContent}${node}`;
            if (description.length > 100000)
              throw new BadRequestException("Lesson content is too long");
            await lessonService.updateLesson(lessonId, { language, description }, user);
            return { displayMode, resourceId };
          },
        );
        return {
          lessonId,
          ...result,
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );

  server.registerTool(
    "remove_lesson_resource",
    {
      description: "Detach an attached resource after confirming its exact ID and lesson revision.",
      inputSchema: asMcpInputSchema(McpToolSchemas.removeLessonResourceInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({
      courseId,
      chapterId,
      lessonId,
      resourceId,
      language,
      expectedRevision,
      confirmResourceId,
    }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await assertLessonInCourse(courseId, chapterId, lessonId, language, user);
        if (resourceId !== confirmResourceId)
          throw new ForbiddenException("Resource confirmation does not match");
        const attached = await fileService.getResourcesForEntity(
          lessonId,
          ENTITY_TYPES.LESSON,
          undefined,
          language,
        );
        if (!attached.some((resource) => resource.id === resourceId))
          throw new NotFoundException("Resource is not attached to this lesson");
        const result = await withExpectedRevision(
          ENTITY_TYPES.LESSON,
          lessonId,
          expectedRevision,
          async () => {
            const unlinked = await resourceLibraryService.unlinkAsset(
              resourceId,
              { entityId: lessonId, entityType: ENTITY_TYPES.LESSON },
              user,
            );
            if (unlinked.deletedUsages > 0)
              await db
                .update(lessonRows)
                .set({ updatedAt: sql`CURRENT_TIMESTAMP` })
                .where(eq(lessonRows.id, lessonId));
            return unlinked;
          },
        );
        return {
          lessonId,
          resourceId,
          deletedUsages: result.deletedUsages,
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );
}
