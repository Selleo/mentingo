import { ENTITY_TYPES, LESSON_TYPES, PERMISSIONS } from "@repo/shared";

import { bumpLessonRevision, findAiMentorLessonInBaseLanguage } from "./mcp-lesson-tools";
import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";

export const MCP_AI_MENTOR_TOOL_NAMES = {
  GET_CONFIGURATION: "get_ai_mentor_configuration",
  REPLACE_CONFIGURATION: "replace_ai_mentor_configuration",
  UPDATE_TRANSLATION: "update_ai_mentor_translation",
} as const;

export function registerMcpAiMentorTools(
  server: McpServer,
  {
    aiMentorConfigurationService,
    assertLessonType,
    courseService,
    db,
    getRevision,
    run,
    withExpectedRevision,
  }: McpToolRegistrationContext,
): void {
  server.registerTool(
    MCP_AI_MENTOR_TOOL_NAMES.GET_CONFIGURATION,
    {
      description:
        "Read the AI Mentor setup of an AI Mentor lesson: its type (teacher or roleplay) with the instructions, scope and opening the mentor follows, in the requested course language. Change it with replace_ai_mentor_configuration (base language) or update_ai_mentor_translation (other languages) using the returned revision.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getAiMentorConfigurationInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, chapterId, lessonId, language }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await assertLessonType(
          courseId,
          chapterId,
          lessonId,
          language,
          LESSON_TYPES.AI_MENTOR,
          user,
        );
        const configuration = await aiMentorConfigurationService.getConfiguration(
          lessonId,
          user,
          language,
        );
        return {
          lessonId,
          courseId,
          chapterId,
          configuration,
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );

  server.registerTool(
    MCP_AI_MENTOR_TOOL_NAMES.REPLACE_CONFIGURATION,
    {
      description:
        "Replace the complete AI Mentor setup of an AI Mentor lesson in the course base language. Send every field of the chosen type (teacher or roleplay); switching the type replaces the previous setup. Update other languages afterwards with update_ai_mentor_translation.",
      inputSchema: asMcpInputSchema(McpToolSchemas.replaceAiMentorConfigurationInputSchema),
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    async ({ courseId, chapterId, lessonId, language, expectedRevision, aiMentorConfiguration }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await findAiMentorLessonInBaseLanguage(
          courseService,
          { courseId, chapterId, lessonId, language },
          user,
        );
        const configuration = await withExpectedRevision(
          ENTITY_TYPES.LESSON,
          lessonId,
          expectedRevision,
          async () => {
            const replaced = await aiMentorConfigurationService.replaceConfiguration(
              lessonId,
              aiMentorConfiguration,
              user,
            );
            await bumpLessonRevision(db, lessonId);
            return replaced;
          },
        );
        return {
          lessonId,
          courseId,
          chapterId,
          configuration,
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );

  server.registerTool(
    MCP_AI_MENTOR_TOOL_NAMES.UPDATE_TRANSLATION,
    {
      description:
        "Translate AI Mentor texts of an AI Mentor lesson into a non-base course language. Send only the texts to change, with the lesson's current mentor type; the mentor type and teaching style stay as defined in the base language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateAiMentorTranslationInputSchema),
    },
    async ({ courseId, chapterId, lessonId, language, expectedRevision, aiMentorTranslation }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await assertLessonType(
          courseId,
          chapterId,
          lessonId,
          language,
          LESSON_TYPES.AI_MENTOR,
          user,
        );
        const configuration = await withExpectedRevision(
          ENTITY_TYPES.LESSON,
          lessonId,
          expectedRevision,
          async () => {
            const translated = await aiMentorConfigurationService.updateTranslations(
              lessonId,
              language,
              aiMentorTranslation,
              user,
            );
            await bumpLessonRevision(db, lessonId);
            return translated;
          },
        );
        return {
          lessonId,
          courseId,
          chapterId,
          configuration,
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );
}
