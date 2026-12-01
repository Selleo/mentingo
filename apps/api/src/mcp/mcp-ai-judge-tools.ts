import { ENTITY_TYPES, LESSON_TYPES, PERMISSIONS } from "@repo/shared";

import { bumpLessonRevision, findAiMentorLessonInBaseLanguage } from "./mcp-lesson-tools";
import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";

export const MCP_AI_JUDGE_TOOL_NAMES = {
  GET_CONFIGURATION: "get_ai_judge_configuration",
  REPLACE_CONFIGURATION: "replace_ai_judge_configuration",
  UPDATE_TRANSLATION: "update_ai_judge_translation",
  VALIDATE_CONFIGURATION: "validate_ai_judge_configuration",
} as const;

export function registerMcpAiJudgeTools(
  server: McpServer,
  {
    aiJudgeConfigurationGenerationService,
    aiJudgeConfigurationService,
    assertLessonType,
    courseService,
    db,
    getRevision,
    run,
    withExpectedRevision,
  }: McpToolRegistrationContext,
): void {
  server.registerTool(
    MCP_AI_JUDGE_TOOL_NAMES.GET_CONFIGURATION,
    {
      description:
        "Read the AI Judge grading setup of an AI Mentor lesson: task goal, passing threshold, criteria with score guidance, and blocking errors, with the IDs needed to edit or translate them. Returns configuration null when the lesson has no AI Judge yet.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getAiJudgeConfigurationInputSchema),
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
        const configuration = await aiJudgeConfigurationService.getConfiguration(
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
    MCP_AI_JUDGE_TOOL_NAMES.REPLACE_CONFIGURATION,
    {
      description:
        "Replace the complete AI Judge grading setup of an AI Mentor lesson in the course base language. Keep the IDs of criteria, score guidance and blocking errors you are editing; omitted items are deleted and items without an ID are created. Other languages keep their translations for kept IDs and are flagged as missing for new texts.",
      inputSchema: asMcpInputSchema(McpToolSchemas.replaceAiJudgeConfigurationInputSchema),
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    async ({ courseId, chapterId, lessonId, language, expectedRevision, aiJudgeConfiguration }) =>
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
            const replaced = await aiJudgeConfigurationService.replaceConfiguration(
              lessonId,
              aiJudgeConfiguration,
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
    MCP_AI_JUDGE_TOOL_NAMES.UPDATE_TRANSLATION,
    {
      description:
        "Translate AI Judge texts of an AI Mentor lesson into a non-base course language. Send only the texts to change, referenced by IDs from get_ai_judge_configuration; scores, thresholds and the set of criteria stay as defined in the base language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateAiJudgeTranslationInputSchema),
    },
    async ({ courseId, chapterId, lessonId, language, expectedRevision, aiJudgeTranslation }) =>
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
            const translated = await aiJudgeConfigurationService.updateTranslations(
              lessonId,
              language,
              aiJudgeTranslation,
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

  server.registerTool(
    MCP_AI_JUDGE_TOOL_NAMES.VALIDATE_CONFIGURATION,
    {
      description:
        "Check a draft AI Judge setup before saving it, without changing anything. Returns passed plus a summary and issues pointing at the configuration, a criterion or a blocking error. Structural problems are reported immediately; otherwise an AI reviewer checks the criteria against the lesson context, which uses AI credits. Pass lessonId when the draft is for an existing lesson.",
      inputSchema: asMcpInputSchema(McpToolSchemas.validateAiJudgeConfigurationInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, lessonId, lessonContext, brief, aiJudgeConfiguration }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const validation = await aiJudgeConfigurationGenerationService.validate(
          { courseId, lessonId, lessonContext, brief, configuration: aiJudgeConfiguration },
          user,
        );
        return { courseId, lessonId, validation };
      }),
  );
}
