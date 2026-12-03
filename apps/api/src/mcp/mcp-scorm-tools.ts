import { ForbiddenException } from "@nestjs/common";
import { ENTITY_TYPES, LESSON_TYPES, PERMISSIONS, SCORM_IMPORT_ACTION } from "@repo/shared";

import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";

export function registerMcpScormTools(
  server: McpServer,
  { categoryService, courseService, run, uploadGrantService }: McpToolRegistrationContext,
): void {
  server.registerTool(
    "create_scorm_course",
    {
      description:
        "Prepare a SCORM course ZIP import. The result provides an exact uploadUrl and either multipart uploadRequest instructions or TUS headers and metadata, depending on transport.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createScormCourseInputSchema),
    },
    async ({
      title,
      description,
      categoryId,
      language,
      filename,
      mimeType,
      size,
      transport,
      thumbnail,
    }) =>
      run([PERMISSIONS.COURSE_CREATE], async (user) => {
        await categoryService.getCategoryById(categoryId, language);
        const input = {
          operation: SCORM_IMPORT_ACTION.CREATE_COURSE,
          targetType: ENTITY_TYPES.COURSE as typeof ENTITY_TYPES.COURSE,
          targetId: categoryId,
          categoryId,
          title,
          description,
          language,
          filename,
          mimeType,
          size,
          ...(thumbnail
            ? {
                thumbnailFilename: thumbnail.filename,
                thumbnailMimeType: thumbnail.mimeType,
                thumbnailSize: thumbnail.size,
              }
            : {}),
        };
        if (transport === "tus") return uploadGrantService.issueScormTusGrant(user, input);
        return uploadGrantService.issueScormGrant(user, input);
      }),
  );

  server.registerTool(
    "create_scorm_lesson",
    {
      description:
        "Prepare a SCORM lesson ZIP import in the course base language. Use the exact returned uploadUrl and multipart or TUS instructions.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createScormLessonInputSchema),
    },
    async ({ courseId, chapterId, title, language, filename, mimeType, size, transport }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        if (
          course.baseLanguage !== language ||
          !course.chapters.some((chapter) => chapter.id === chapterId)
        )
          throw new ForbiddenException("Use the course base language and a chapter in this course");
        const input = {
          operation: SCORM_IMPORT_ACTION.CREATE_LESSON,
          targetType: ENTITY_TYPES.CHAPTER as typeof ENTITY_TYPES.CHAPTER,
          targetId: chapterId,
          title,
          language,
          filename,
          mimeType,
          size,
        };
        if (transport === "tus") return uploadGrantService.issueScormTusGrant(user, input);
        return uploadGrantService.issueScormGrant(user, input);
      }),
  );

  server.registerTool(
    "update_scorm_lesson",
    {
      description:
        "Prepare a SCORM ZIP upload for another language of an existing lesson. Use the exact returned uploadUrl and multipart or TUS instructions.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateScormLessonInputSchema),
    },
    async ({
      courseId,
      chapterId,
      lessonId,
      title,
      language,
      filename,
      mimeType,
      size,
      transport,
    }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        const lesson = course.chapters
          .find((chapter) => chapter.id === chapterId)
          ?.lessons?.find((item) => item.id === lessonId);
        if (
          !lesson ||
          lesson.type !== LESSON_TYPES.SCORM ||
          !course.availableLocales.includes(language)
        )
          throw new ForbiddenException("SCORM lesson or language is outside this course");
        const input = {
          operation: SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE,
          targetType: ENTITY_TYPES.LESSON as typeof ENTITY_TYPES.LESSON,
          targetId: lessonId,
          title,
          language,
          filename,
          mimeType,
          size,
        };
        if (transport === "tus") return uploadGrantService.issueScormTusGrant(user, input);
        return uploadGrantService.issueScormGrant(user, input);
      }),
  );
}
