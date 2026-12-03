import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { ENTITY_TYPES, FEATURES, LESSON_TYPES, PERMISSIONS } from "@repo/shared";
import { eq, sql } from "drizzle-orm";

import { lessons as lessonRows } from "src/storage/schema";

import {
  findAttachedQuizQuestionImageResourceIds,
  resolveMcpQuizQuestionImages,
  withMcpQuizQuestionImageResourceIds,
} from "./mcp-quiz-question-images";
import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";
import type { DatabasePg } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { CourseService } from "src/courses/course.service";

type AiMentorLessonLocation = {
  courseId: string;
  chapterId: string;
  lessonId: string;
  language: Parameters<CourseService["getBetaCourseById"]>[1];
};

/** Lesson revisions hash the lesson row, so edits stored in child tables must touch it. */
export async function bumpLessonRevision(db: DatabasePg, lessonId: string): Promise<void> {
  await db
    .update(lessonRows)
    .set({
      updatedAt: sql`GREATEST(CURRENT_TIMESTAMP, ${lessonRows.updatedAt} + interval '1 millisecond')`,
    })
    .where(eq(lessonRows.id, lessonId));
}

/** Mentor and judge setups are stored in the course base language; translations have their own tools. */
export async function findAiMentorLessonInBaseLanguage(
  courseService: CourseService,
  { courseId, chapterId, lessonId, language }: AiMentorLessonLocation,
  user: CurrentUserType,
) {
  const course = await courseService.getBetaCourseById(courseId, language, user);
  if (course.baseLanguage !== language)
    throw new ForbiddenException(
      "Use the course base language to replace AI Mentor or AI Judge settings; use the translation tools for other languages",
    );
  const lesson = course.chapters
    .find((chapter) => chapter.id === chapterId)
    ?.lessons?.find((item) => item.id === lessonId);
  if (!lesson || lesson.type !== LESSON_TYPES.AI_MENTOR)
    throw new NotFoundException("Lesson type or parent does not match");
  return lesson;
}

export function registerMcpLessonTools(
  server: McpServer,
  {
    aiJudgeConfigurationService,
    aiMentorConfigurationService,
    assertFeatureEnabled,
    assertLessonType,
    chapterRepository,
    courseService,
    db,
    getRevision,
    lessonService,
    quizAuthoringService,
    run,
    withExpectedRevision,
  }: McpToolRegistrationContext,
): void {
  server.registerTool(
    "list_lessons",
    {
      description: "List lessons in one chapter, in display order, with IDs and types.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listLessonsInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, chapterId, language }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        const chapter = course.chapters.find((item) => item.id === chapterId);
        if (!chapter) throw new ForbiddenException("Chapter is outside this course");
        return {
          courseId,
          chapterId,
          language,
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
    "get_lesson",
    {
      description: "Read editable lesson title, content and type by ID.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getLessonInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ courseId, chapterId, lessonId, language }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        const lesson = course.chapters
          .find((chapter) => chapter.id === chapterId)
          ?.lessons?.find((item) => item.id === lessonId);
        if (!lesson) throw new ForbiddenException("Lesson is outside this chapter");
        const details = (await chapterRepository.getBetaChapterLessons(chapterId, language)).find(
          (item) => item.id === lessonId,
        );
        if (!details) throw new NotFoundException("Lesson not found");
        const quizQuestions =
          lesson.type === LESSON_TYPES.QUIZ
            ? (await quizAuthoringService.getLegacyQuizLessonForAuthoring(lessonId, language))
                ?.questions
            : undefined;
        const questions = quizQuestions
          ? await withMcpQuizQuestionImageResourceIds(quizAuthoringService, quizQuestions)
          : details.questions;
        return {
          id: lesson.id,
          courseId,
          chapterId,
          language,
          title: lesson.title,
          type: lesson.type,
          description: lesson.description,
          displayOrder: lesson.displayOrder,
          thresholdScore: details.thresholdScore,
          attemptsLimit: details.attemptsLimit,
          quizCooldownInHours: details.quizCooldownInHours,
          questions,
          aiMentor: details.aiMentor
            ? {
                name: details.aiMentor.name,
                voiceMode: details.aiMentor.voiceMode,
                ttsPreset: details.aiMentor.ttsPreset,
              }
            : null,
          lessonResources: details.lessonResources?.map((resource) => ({
            id: resource.id,
            title: resource.title,
            contentType: resource.contentType,
            fileUrl: resource.fileUrl,
          })),
          liveTrainingId: details.liveTrainingId,
          scormPackageLanguages: details.scormPackageLanguages,
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );

  server.registerTool(
    "create_content_lesson",
    {
      description: "Create a content lesson in a chapter using the course base language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createContentLessonInputSchema),
    },
    async ({ courseId, chapterId, language, title, description }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        if (
          language !== course.baseLanguage ||
          !course.chapters.some((chapter) => chapter.id === chapterId)
        )
          throw new ForbiddenException("Use the course base language and a chapter in this course");
        const id = await lessonService.createLessonForChapter(
          { chapterId, title, description, type: LESSON_TYPES.CONTENT },
          user,
        );
        return { id, courseId, chapterId, language };
      }),
  );

  server.registerTool(
    "update_content_lesson",
    {
      description:
        "Replace a content lesson title or complete Tiptap HTML body in an available course language. To add an uploaded file with preview or download mode while preserving the existing body, use insert_lesson_resource instead.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateContentLessonInputSchema),
    },
    async ({ courseId, chapterId, lessonId, language, title, description, expectedRevision }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        if (title === undefined && description === undefined)
          throw new ForbiddenException("No changes supplied");
        const course = await courseService.getBetaCourseById(courseId, language, user);
        const lesson = course.chapters
          .find((chapter) => chapter.id === chapterId)
          ?.lessons?.find((item) => item.id === lessonId);
        if (!lesson || lesson.type !== LESSON_TYPES.CONTENT)
          throw new ForbiddenException("Content lesson is outside this chapter");
        await withExpectedRevision(ENTITY_TYPES.LESSON, lessonId, expectedRevision, () =>
          lessonService.updateLesson(lessonId, { language, title, description }, user),
        );
        return {
          id: lessonId,
          courseId,
          chapterId,
          language,
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );

  server.registerTool(
    "delete_content_lesson",
    {
      description: "Permanently delete a content lesson after confirming its exact title.",
      inputSchema: asMcpInputSchema(McpToolSchemas.deleteContentLessonInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ courseId, chapterId, lessonId, language, confirmTitle, expectedRevision }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        const lesson = course.chapters
          .find((chapter) => chapter.id === chapterId)
          ?.lessons?.find((item) => item.id === lessonId);
        if (!lesson || lesson.type !== LESSON_TYPES.CONTENT || lesson.title !== confirmTitle)
          throw new ForbiddenException("Lesson or title confirmation does not match");
        await withExpectedRevision(ENTITY_TYPES.LESSON, lessonId, expectedRevision, () =>
          lessonService.removeLesson(lessonId, user),
        );
        return { deletedId: lessonId, courseId, chapterId };
      }),
  );

  server.registerTool(
    "create_quiz_lesson",
    {
      description:
        "Create a quiz lesson with typed questions and answer options using the native quiz authoring rules. To show an image with a question, upload it with request_quiz_question_image_upload and pass data.resourceId from the upload response as that question's photoResourceId.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createQuizLessonInputSchema),
    },
    async ({
      courseId,
      chapterId,
      language,
      title,
      description,
      thresholdScore,
      attemptsLimit,
      quizCooldownInHours,
      questions,
    }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        if (
          course.baseLanguage !== language ||
          !course.chapters.some((chapter) => chapter.id === chapterId)
        )
          throw new ForbiddenException("Use the course base language and a chapter in this course");
        const questionsWithImages = await resolveMcpQuizQuestionImages(
          quizAuthoringService,
          questions,
          user,
        );
        const id = await lessonService.createQuizLesson(
          {
            chapterId,
            title,
            description,
            type: LESSON_TYPES.QUIZ,
            thresholdScore,
            attemptsLimit,
            quizCooldownInHours,
            questions: questionsWithImages,
          },
          user,
        );
        return {
          id,
          courseId,
          chapterId,
          language,
          revision: await getRevision(ENTITY_TYPES.LESSON, id),
        };
      }),
  );

  server.registerTool(
    "update_quiz_lesson",
    {
      description:
        "Update quiz settings and the complete typed question set after checking the lesson revision. Keep each question's photoResourceId from get_lesson to preserve its image, pass data.resourceId from a request_quiz_question_image_upload upload to replace it, or pass null to remove it.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateQuizLessonInputSchema),
    },
    async ({
      courseId,
      chapterId,
      lessonId,
      language,
      expectedRevision,
      title,
      description,
      thresholdScore,
      attemptsLimit,
      quizCooldownInHours,
      questions,
    }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await assertLessonType(courseId, chapterId, lessonId, language, LESSON_TYPES.QUIZ, user);
        const currentQuiz = await quizAuthoringService.getLegacyQuizLessonForAuthoring(
          lessonId,
          language,
        );
        const questionsWithImages = await resolveMcpQuizQuestionImages(
          quizAuthoringService,
          questions,
          user,
          await findAttachedQuizQuestionImageResourceIds(
            quizAuthoringService,
            currentQuiz?.questions,
          ),
        );
        await withExpectedRevision(ENTITY_TYPES.LESSON, lessonId, expectedRevision, () =>
          lessonService.updateQuizLesson(
            lessonId,
            {
              language,
              title,
              description,
              type: LESSON_TYPES.QUIZ,
              thresholdScore,
              attemptsLimit,
              quizCooldownInHours,
              questions: questionsWithImages,
            },
            user,
          ),
        );
        return {
          id: lessonId,
          language,
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );

  server.registerTool(
    "create_ai_mentor_lesson",
    {
      description:
        "Create an AI Mentor lesson using Mentingo's mentor and judge configuration validators.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createAiMentorLessonInputSchema),
    },
    async ({
      courseId,
      chapterId,
      language,
      title,
      description,
      aiMentorConfiguration,
      aiJudgeConfiguration,
      name,
      voiceMode,
      ttsPreset,
      customTtsReference,
    }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        if (
          course.baseLanguage !== language ||
          !course.chapters.some((chapter) => chapter.id === chapterId)
        )
          throw new ForbiddenException("Use the course base language and a chapter in this course");
        const id = await lessonService.createAiMentorLesson(
          {
            chapterId,
            title,
            description,
            aiMentorConfiguration,
            aiJudgeConfiguration,
            name,
            voiceMode,
            ttsPreset,
            customTtsReference,
          },
          user,
        );
        return {
          id,
          courseId,
          chapterId,
          language,
          revision: await getRevision(ENTITY_TYPES.LESSON, id),
        };
      }),
  );

  server.registerTool(
    "update_ai_mentor_lesson",
    {
      description:
        "Update AI Mentor lesson metadata in any course language, or replace the mentor/judge configuration in the course base language. Prefer replace_ai_mentor_configuration and replace_ai_judge_configuration for configuration-only edits, and the translation tools for other languages.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateAiMentorLessonInputSchema),
    },
    async ({
      courseId,
      chapterId,
      lessonId,
      language,
      expectedRevision,
      title,
      description,
      aiMentorConfiguration,
      aiJudgeConfiguration,
      name,
      voiceMode,
      ttsPreset,
      customTtsReference,
    }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const lessonLocation = { courseId, chapterId, lessonId, language };
        const currentLesson =
          aiMentorConfiguration || aiJudgeConfiguration
            ? await findAiMentorLessonInBaseLanguage(courseService, lessonLocation, user)
            : await assertLessonType(
                courseId,
                chapterId,
                lessonId,
                language,
                LESSON_TYPES.AI_MENTOR,
                user,
              );
        const hasMetadata = [
          title,
          description,
          name,
          voiceMode,
          ttsPreset,
          customTtsReference,
        ].some((value) => value !== undefined);
        if (!hasMetadata && !aiMentorConfiguration && !aiJudgeConfiguration)
          throw new ForbiddenException("No changes supplied");
        await withExpectedRevision(ENTITY_TYPES.LESSON, lessonId, expectedRevision, async () => {
          if (hasMetadata)
            await lessonService.updateAiMentorLesson(
              lessonId,
              {
                language,
                title: title ?? currentLesson.title,
                description,
                name,
                voiceMode,
                ttsPreset,
                customTtsReference,
              },
              user,
            );
          if (aiMentorConfiguration)
            await aiMentorConfigurationService.replaceConfiguration(
              lessonId,
              aiMentorConfiguration,
              user,
            );
          if (aiJudgeConfiguration)
            await aiJudgeConfigurationService.replaceConfiguration(
              lessonId,
              aiJudgeConfiguration,
              user,
            );
          if (aiMentorConfiguration || aiJudgeConfiguration) await bumpLessonRevision(db, lessonId);
        });
        return {
          id: lessonId,
          language,
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );

  server.registerTool(
    "create_embed_lesson",
    {
      description:
        "Create an external embed lesson with HTTPS resources through native embed authoring.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createEmbedLessonInputSchema),
    },
    async ({ courseId, chapterId, language, title, resources }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        if (
          course.baseLanguage !== language ||
          !course.chapters.some((chapter) => chapter.id === chapterId)
        )
          throw new ForbiddenException("Use the course base language and a chapter in this course");
        const lesson = await lessonService.createEmbedLesson(
          { chapterId, title, type: LESSON_TYPES.EMBED, resources },
          user,
        );
        return {
          id: lesson.id,
          courseId,
          chapterId,
          language,
          revision: await getRevision(ENTITY_TYPES.LESSON, lesson.id),
        };
      }),
  );

  server.registerTool(
    "update_embed_lesson",
    {
      description:
        "Update an embed lesson's title and HTTPS resources after checking its revision.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateEmbedLessonInputSchema),
    },
    async ({ courseId, chapterId, lessonId, language, expectedRevision, title, resources }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await assertLessonType(courseId, chapterId, lessonId, language, LESSON_TYPES.EMBED, user);
        await withExpectedRevision(ENTITY_TYPES.LESSON, lessonId, expectedRevision, () =>
          lessonService.updateEmbedLesson(lessonId, user, {
            lessonId,
            language,
            title,
            type: LESSON_TYPES.EMBED,
            resources,
          }),
        );
        return {
          id: lessonId,
          language,
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );

  server.registerTool(
    "create_live_training_lesson",
    {
      description:
        "Create a live training lesson, linking an eligible training or creating one through the native service.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createLiveTrainingLessonInputSchema),
    },
    async ({ courseId, idempotencyKey: _idempotencyKey, ...body }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.LIVE_TRAINING);
        const course = await courseService.getBetaCourseById(courseId, body.language, user);
        if (
          course.baseLanguage !== body.language ||
          !course.chapters.some((chapter) => chapter.id === body.chapterId)
        )
          throw new ForbiddenException("Use the course base language and a chapter in this course");
        const result = await lessonService.createLiveTrainingLesson(body, user);
        return {
          id: result.lessonId,
          liveTrainingId: result.liveTrainingId,
          courseId,
          chapterId: body.chapterId,
          revision: await getRevision(ENTITY_TYPES.LESSON, result.lessonId),
        };
      }),
  );

  server.registerTool(
    "update_live_training_lesson",
    {
      description:
        "Attach an eligible training to another course language of an existing live training lesson.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateLiveTrainingLessonInputSchema),
    },
    async ({ courseId, chapterId, lessonId, expectedRevision, ...body }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.LIVE_TRAINING);
        await assertLessonType(
          courseId,
          chapterId,
          lessonId,
          body.language,
          LESSON_TYPES.LIVE_TRAINING,
          user,
        );
        const result = await withExpectedRevision(
          ENTITY_TYPES.LESSON,
          lessonId,
          expectedRevision,
          async () => {
            const attached = await lessonService.attachLiveTrainingLesson(lessonId, body, user);
            await bumpLessonRevision(db, lessonId);
            return attached;
          },
        );
        return {
          id: lessonId,
          liveTrainingId: result.liveTrainingId,
          language: body.language,
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );

  server.registerTool(
    "reorder_lesson",
    {
      description: "Move a lesson to a one-based position within its current chapter.",
      inputSchema: asMcpInputSchema(McpToolSchemas.reorderLessonInputSchema),
    },
    async ({ courseId, chapterId, lessonId, language, displayOrder, expectedRevision }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        const chapter = course.chapters.find((item) => item.id === chapterId);
        if (!chapter?.lessons?.some((lesson) => lesson.id === lessonId))
          throw new NotFoundException("Lesson is outside this chapter");
        if (displayOrder > chapter.lessons.length)
          throw new ForbiddenException("Lesson position is outside this chapter");
        await withExpectedRevision(ENTITY_TYPES.LESSON, lessonId, expectedRevision, () =>
          lessonService.updateLessonDisplayOrder({
            lessonId,
            displayOrder,
            currentUser: user,
          }),
        );
        const updated = await courseService.getBetaCourseById(courseId, language, user);
        return {
          chapterId,
          lessonIds:
            updated.chapters
              .find((item) => item.id === chapterId)
              ?.lessons?.map((lesson) => lesson.id) ?? [],
          revision: await getRevision(ENTITY_TYPES.LESSON, lessonId),
        };
      }),
  );

  server.registerTool(
    "delete_lesson",
    {
      description:
        "Delete any supported lesson type after confirming its exact title, type, and revision.",
      inputSchema: asMcpInputSchema(McpToolSchemas.deleteLessonInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({
      courseId,
      chapterId,
      lessonId,
      language,
      expectedRevision,
      confirmTitle,
      confirmType,
    }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => {
        const course = await courseService.getBetaCourseById(courseId, language, user);
        const lesson = course.chapters
          .find((chapter) => chapter.id === chapterId)
          ?.lessons?.find((item) => item.id === lessonId);
        if (!lesson || lesson.title !== confirmTitle || lesson.type !== confirmType)
          throw new ForbiddenException("Lesson title or type confirmation does not match");
        await withExpectedRevision(ENTITY_TYPES.LESSON, lessonId, expectedRevision, () =>
          lessonService.removeLesson(lessonId, user),
        );
        return { deletedId: lessonId, chapterId, type: lesson.type };
      }),
  );
}
