import {
  ARTICLE_STATUS,
  AI_MENTOR_TTS_PRESET,
  AI_MENTOR_VOICE_MODE,
  COURSE_STATUSES,
  ENTITY_TYPES,
  LEARNING_PATH_STATUSES,
  NEWS_STATUS,
  ALLOWED_LESSON_IMAGE_FILE_TYPES,
  ALLOWED_PDF_FILE_TYPES,
  ALLOWED_EXCEL_FILE_TYPES,
  ALLOWED_WORD_FILE_TYPES,
  ALLOWED_PRESENTATION_FILE_TYPES,
  SUPPORTED_LANGUAGES,
  MAX_FILE_SIZE_BYTES,
  MAX_SCORM_PACKAGE_SIZE_BYTES,
  MAX_SCORM_THUMBNAIL_FILE_SIZE_BYTES,
  MAX_VIDEO_FILE_SIZE_BYTES,
} from "@repo/shared";
import { Type } from "@sinclair/typebox";

import { aiJudgeGenerationLessonContextSchema } from "src/ai/judge-configuration-generation/schemas/ai-judge-configuration-generation.schema";
import { updateArticleTranslationSchema } from "src/articles/schemas/updateArticle.schema";
import { categoryLanguageSchema } from "src/category/schemas/category.schema";
import { sortCategoryFieldsOptions } from "src/category/schemas/categoryQuery";
import { categoryCreateSchema } from "src/category/schemas/createCategorySchema";
import { createCourseSchema } from "src/courses/schemas/createCourse.schema";
import { updateCourseSchema } from "src/courses/schemas/updateCourse.schema";
import { certificateValiditySchema } from "src/courses/types/settings";
import { ALLOWED_MIME_TYPES } from "src/file/file.constants";
import { createLearningPathSchema } from "src/learning-path/learning-path.schema";
import { updateLearningPathSettingsSchema } from "src/learning-path/types/learning-path-settings.types";
import {
  aiJudgeConfigurationInputSchema,
  updateAiJudgeConfigurationTranslationSchema,
} from "src/lesson/ai-judge-configuration/ai-judge-configuration.schema";
import {
  aiMentorConfigurationContentSchema,
  updateAiMentorConfigurationTranslationSchema,
} from "src/lesson/ai-mentor-configuration/schemas/ai-mentor-configuration.schema";
import {
  adminQuestionSchema,
  attachLiveTrainingLessonSchema,
  createLiveTrainingLessonSchema,
} from "src/lesson/lesson.schema";
import { SCORM_PACKAGE_MIME_TYPES } from "src/scorm/scorm-package-limits";

import { MCP_RESOURCE_DISPLAY_MODES } from "./mcp-content-resource";

const languageInputSchema = Type.Enum(SUPPORTED_LANGUAGES);
const uuidInputSchema = Type.String({ format: "uuid" });
const revisionInputSchema = Type.String({ minLength: 1 });
const idempotencyKeyInputSchema = Type.String({ minLength: 8, maxLength: 128 });

export const getMyCapabilitiesInputSchema = Type.Object({}, { additionalProperties: false });

export const listCoursesInputSchema = Type.Object(
  {
    language: languageInputSchema,
    query: Type.Optional(Type.String({ maxLength: 200 })),
    status: Type.Optional(Type.Enum(COURSE_STATUSES)),
    page: Type.Optional(Type.Integer({ minimum: 1 })),
    pageSize: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
  },
  { additionalProperties: false },
);

export const getCourseInputSchema = Type.Object(
  { courseId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const getCourseSettingsInputSchema = Type.Object(
  { courseId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const listCourseGroupDeadlinesInputSchema = Type.Object(
  { courseId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const setCourseGroupDeadlineInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    groupId: uuidInputSchema,
    dueDate: Type.Union([Type.String({ format: "date-time" }), Type.Null()], {
      description: "ISO 8601 timestamp with timezone, or null to clear the deadline.",
    }),
  },
  { additionalProperties: false },
);

export const listChaptersInputSchema = Type.Object(
  { courseId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const listCourseLanguagesInputSchema = getCourseInputSchema;
export const getChapterInputSchema = Type.Object(
  { courseId: uuidInputSchema, chapterId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const setCourseStatusInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    language: languageInputSchema,
    status: Type.Enum(COURSE_STATUSES),
    expectedRevision: revisionInputSchema,
    confirmPublish: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

export const deleteCourseInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    confirmTitle: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export const setCourseCertificateEnabledInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    language: languageInputSchema,
    enabled: Type.Boolean(),
    expectedRevision: revisionInputSchema,
  },
  { additionalProperties: false },
);

export const setCoursePricingInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    language: languageInputSchema,
    priceInCents: Type.Integer({ minimum: 0 }),
    currency: Type.String({ minLength: 3, maxLength: 3, pattern: "^[A-Za-z]{3}$" }),
    expectedRevision: revisionInputSchema,
  },
  { additionalProperties: false },
);

export const updateCourseMediaInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    language: languageInputSchema,
    thumbnailPositionY: Type.Integer({ minimum: 0, maximum: 100 }),
    expectedRevision: revisionInputSchema,
  },
  { additionalProperties: false },
);

export const reorderChapterInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    language: languageInputSchema,
    displayOrder: Type.Integer({ minimum: 1 }),
    expectedRevision: revisionInputSchema,
  },
  { additionalProperties: false },
);

export const deleteChapterInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    confirmTitle: Type.String({ minLength: 1 }),
    confirmLessonIds: Type.Array(uuidInputSchema, { uniqueItems: true }),
  },
  { additionalProperties: false },
);

export const reorderLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
    displayOrder: Type.Integer({ minimum: 1 }),
    expectedRevision: revisionInputSchema,
  },
  { additionalProperties: false },
);

export const deleteLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    confirmTitle: Type.String({ minLength: 1 }),
    confirmType: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export const listLessonResourcesInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
  },
  { additionalProperties: false },
);
export const insertLessonResourceInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    resourceId: uuidInputSchema,
    language: languageInputSchema,
    displayMode: Type.Enum(MCP_RESOURCE_DISPLAY_MODES, {
      description:
        "Use preview for images, videos, PDFs and presentations; use download for PDFs, presentations and documents.",
    }),
    expectedRevision: revisionInputSchema,
  },
  { additionalProperties: false },
);
export const removeLessonResourceInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    resourceId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    confirmResourceId: uuidInputSchema,
  },
  { additionalProperties: false },
);

export const listArticlesInputSchema = Type.Object(
  {
    language: languageInputSchema,
    status: Type.Optional(Type.Enum(ARTICLE_STATUS)),
    query: Type.Optional(Type.String({ maxLength: 200 })),
    page: Type.Optional(Type.Integer({ minimum: 1 })),
  },
  { additionalProperties: false },
);

export const setNewsStatusInputSchema = Type.Object(
  {
    id: uuidInputSchema,
    language: languageInputSchema,
    status: Type.Enum(NEWS_STATUS),
    expectedRevision: revisionInputSchema,
    confirmPublish: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

export const requestAuthoringUploadInputSchema = Type.Object(
  {
    targetType: Type.Union([
      Type.Literal(ENTITY_TYPES.LESSON),
      Type.Literal(ENTITY_TYPES.ARTICLES),
      Type.Literal(ENTITY_TYPES.NEWS),
    ]),
    targetId: uuidInputSchema,
    language: languageInputSchema,
    filename: Type.String({ minLength: 1, maxLength: 255 }),
    mimeType: Type.String({ minLength: 3, maxLength: 200 }),
    size: Type.Integer({ minimum: 1, maximum: MAX_FILE_SIZE_BYTES }),
  },
  { additionalProperties: false },
);

export const requestQuizQuestionImageUploadInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    language: languageInputSchema,
    filename: Type.String({ minLength: 1, maxLength: 255 }),
    mimeType: Type.Union(ALLOWED_LESSON_IMAGE_FILE_TYPES.map((type) => Type.Literal(type))),
    size: Type.Integer({ minimum: 1, maximum: MAX_FILE_SIZE_BYTES }),
  },
  { additionalProperties: false },
);

export const getVideoUploadStatusInputSchema = Type.Object(
  { uploadId: uuidInputSchema },
  { additionalProperties: false },
);

export const requestCourseUploadInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    language: languageInputSchema,
    kind: Type.Union([Type.Literal("thumbnail"), Type.Literal("certificateSignature")]),
    filename: Type.String({ minLength: 1, maxLength: 255 }),
    mimeType: Type.String({ minLength: 3, maxLength: 200 }),
    size: Type.Integer({ minimum: 1, maximum: MAX_FILE_SIZE_BYTES }),
    thumbnailPositionY: Type.Optional(Type.Integer({ minimum: 0, maximum: 100 })),
  },
  { additionalProperties: false },
);

export const requestDevelopmentPathUploadInputSchema = Type.Object(
  {
    pathId: uuidInputSchema,
    kind: Type.Union([Type.Literal("thumbnail"), Type.Literal("certificateSignature")]),
    filename: Type.String({ minLength: 1, maxLength: 255 }),
    mimeType: Type.String({ minLength: 3, maxLength: 200 }),
    size: Type.Integer({ minimum: 1, maximum: MAX_FILE_SIZE_BYTES }),
  },
  { additionalProperties: false },
);

export const requestEditorialCoverUploadInputSchema = Type.Object(
  {
    targetType: Type.Union([Type.Literal(ENTITY_TYPES.ARTICLES), Type.Literal(ENTITY_TYPES.NEWS)]),
    targetId: uuidInputSchema,
    language: languageInputSchema,
    filename: Type.String({ minLength: 1, maxLength: 255 }),
    mimeType: Type.String({ minLength: 3, maxLength: 200 }),
    size: Type.Integer({ minimum: 1, maximum: MAX_FILE_SIZE_BYTES }),
    translations: Type.Array(updateArticleTranslationSchema, { minItems: 1 }),
  },
  { additionalProperties: false },
);

export const requestAiMentorAvatarUploadInputSchema = Type.Object(
  {
    lessonId: uuidInputSchema,
    filename: Type.String({ minLength: 1, maxLength: 255 }),
    mimeType: Type.String({ minLength: 3, maxLength: 200 }),
    size: Type.Integer({ minimum: 1, maximum: MAX_FILE_SIZE_BYTES }),
  },
  { additionalProperties: false },
);

export const initVideoUploadInputSchema = Type.Object(
  {
    targetType: Type.Union([
      Type.Literal(ENTITY_TYPES.COURSE),
      Type.Literal(ENTITY_TYPES.LESSON),
      Type.Literal(ENTITY_TYPES.ARTICLES),
      Type.Literal(ENTITY_TYPES.NEWS),
    ]),
    targetId: uuidInputSchema,
    language: languageInputSchema,
    filename: Type.String({ minLength: 1, maxLength: 255 }),
    mimeType: Type.String({ minLength: 3, maxLength: 200 }),
    size: Type.Integer({ minimum: 1, maximum: MAX_VIDEO_FILE_SIZE_BYTES }),
  },
  { additionalProperties: false },
);

const scormPackageInput = {
  filename: Type.String({ minLength: 5, maxLength: 255, pattern: "\\.zip$" }),
  mimeType: Type.Enum(SCORM_PACKAGE_MIME_TYPES),
  size: Type.Integer({ minimum: 1, maximum: MAX_SCORM_PACKAGE_SIZE_BYTES }),
  transport: Type.Optional(Type.Union([Type.Literal("multipart"), Type.Literal("tus")])),
};

export const requestGenericFileUploadInputSchema = Type.Object(
  {
    resource: Type.Union(
      [
        Type.Literal(ENTITY_TYPES.COURSE),
        Type.Literal(ENTITY_TYPES.LESSON),
        Type.Literal(ENTITY_TYPES.ARTICLES),
        Type.Literal(ENTITY_TYPES.NEWS),
      ],
      {
        description:
          "Use articles or news for files inserted into editorial rich content; course or lesson is the raw generic file flow for course/quiz images.",
      },
    ),
    targetId: Type.Optional(
      Type.String({
        format: "uuid",
        description:
          "Required for articles/news: ID returned by get_article/get_news or create_article/create_news.",
      }),
    ),
    language: Type.Optional(
      Type.Enum(SUPPORTED_LANGUAGES, {
        description:
          "Required for articles/news: the content language where this file will be inserted.",
      }),
    ),
    filename: Type.String({ minLength: 1, maxLength: 255 }),
    mimeType: Type.Union(
      [
        ...new Set([
          ...ALLOWED_MIME_TYPES.filter((type) => !type.startsWith("video/")),
          ...ALLOWED_LESSON_IMAGE_FILE_TYPES,
          ...ALLOWED_PDF_FILE_TYPES,
          ...ALLOWED_EXCEL_FILE_TYPES,
          ...ALLOWED_WORD_FILE_TYPES,
          ...ALLOWED_PRESENTATION_FILE_TYPES,
        ]),
      ].map((type) => Type.Literal(type)),
    ),
    size: Type.Integer({ minimum: 1, maximum: MAX_FILE_SIZE_BYTES }),
  },
  { additionalProperties: false },
);

const scormThumbnailInputSchema = Type.Object(
  {
    filename: Type.String({ minLength: 1, maxLength: 255 }),
    mimeType: Type.Union(ALLOWED_LESSON_IMAGE_FILE_TYPES.map((type) => Type.Literal(type))),
    size: Type.Integer({ minimum: 1, maximum: MAX_SCORM_THUMBNAIL_FILE_SIZE_BYTES }),
  },
  { additionalProperties: false },
);

export const createScormCourseInputSchema = Type.Object(
  {
    title: Type.String({ minLength: 1, maxLength: 500 }),
    description: Type.String({ maxLength: 20000 }),
    categoryId: uuidInputSchema,
    language: languageInputSchema,
    ...scormPackageInput,
    thumbnail: Type.Optional(scormThumbnailInputSchema),
  },
  { additionalProperties: false },
);

export const createScormLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    title: Type.String({ minLength: 1, maxLength: 500 }),
    language: languageInputSchema,
    ...scormPackageInput,
  },
  { additionalProperties: false },
);

export const updateScormLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    title: Type.String({ minLength: 1, maxLength: 500 }),
    language: languageInputSchema,
    ...scormPackageInput,
  },
  { additionalProperties: false },
);

const quizQuestionsInputSchema = Type.Array(
  Type.Object(
    {
      ...Type.Omit(adminQuestionSchema, ["photoS3Key"]).properties,
      photoResourceId: Type.Optional(
        Type.Union([uuidInputSchema, Type.Null()], {
          description:
            "Image shown with the question: data.resourceId from a request_quiz_question_image_upload upload, or the unchanged photoResourceId from get_lesson. Required for photo question types; null or omitted means no image.",
        }),
      ),
    },
    { additionalProperties: false },
  ),
  { minItems: 1 },
);

export const createQuizLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    language: languageInputSchema,
    idempotencyKey: idempotencyKeyInputSchema,
    title: Type.String({ minLength: 1, maxLength: 500 }),
    description: Type.Optional(Type.String({ maxLength: 100000 })),
    thresholdScore: Type.Integer({ minimum: 0, maximum: 100 }),
    attemptsLimit: Type.Union([Type.Integer({ minimum: 1 }), Type.Null()]),
    quizCooldownInHours: Type.Union([Type.Integer({ minimum: 1 }), Type.Null()]),
    questions: quizQuestionsInputSchema,
  },
  { additionalProperties: false },
);

export const updateQuizLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    title: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
    description: Type.Optional(Type.String({ maxLength: 100000 })),
    thresholdScore: Type.Optional(Type.Integer({ minimum: 0, maximum: 100 })),
    attemptsLimit: Type.Optional(Type.Union([Type.Integer({ minimum: 1 }), Type.Null()])),
    quizCooldownInHours: Type.Optional(Type.Union([Type.Integer({ minimum: 1 }), Type.Null()])),
    questions: quizQuestionsInputSchema,
  },
  { additionalProperties: false },
);

const aiMentorFields = {
  name: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
  voiceMode: Type.Optional(Type.Enum(AI_MENTOR_VOICE_MODE)),
  ttsPreset: Type.Optional(Type.Enum(AI_MENTOR_TTS_PRESET)),
  customTtsReference: Type.Optional(Type.Union([Type.String(), Type.Null()])),
};

export const createAiMentorLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    language: languageInputSchema,
    idempotencyKey: idempotencyKeyInputSchema,
    title: Type.String({ minLength: 1, maxLength: 500 }),
    description: Type.Optional(Type.String({ maxLength: 100000 })),
    aiMentorConfiguration: aiMentorConfigurationContentSchema,
    aiJudgeConfiguration: aiJudgeConfigurationInputSchema,
    ...aiMentorFields,
  },
  { additionalProperties: false },
);

export const updateAiMentorLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    title: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
    description: Type.Optional(Type.String({ maxLength: 100000 })),
    aiMentorConfiguration: Type.Optional(aiMentorConfigurationContentSchema),
    aiJudgeConfiguration: Type.Optional(aiJudgeConfigurationInputSchema),
    ...aiMentorFields,
  },
  { additionalProperties: false },
);

export const getAiMentorConfigurationInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
  },
  { additionalProperties: false },
);

export const replaceAiMentorConfigurationInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    aiMentorConfiguration: aiMentorConfigurationContentSchema,
  },
  { additionalProperties: false },
);

export const updateAiMentorTranslationInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    aiMentorTranslation: updateAiMentorConfigurationTranslationSchema,
  },
  { additionalProperties: false },
);

export const validateAiJudgeConfigurationInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    lessonId: Type.Optional(uuidInputSchema),
    lessonContext: aiJudgeGenerationLessonContextSchema,
    brief: Type.Optional(Type.String({ minLength: 1 })),
    aiJudgeConfiguration: aiJudgeConfigurationInputSchema,
  },
  { additionalProperties: false },
);

export const getAiJudgeConfigurationInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
  },
  { additionalProperties: false },
);

export const replaceAiJudgeConfigurationInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    aiJudgeConfiguration: aiJudgeConfigurationInputSchema,
  },
  { additionalProperties: false },
);

export const updateAiJudgeTranslationInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    aiJudgeTranslation: updateAiJudgeConfigurationTranslationSchema,
  },
  { additionalProperties: false },
);

const embedResourceInputSchema = Type.Object(
  {
    id: Type.Optional(uuidInputSchema),
    fileUrl: Type.String({ format: "uri", pattern: "^https://" }),
    allowFullscreen: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

export const createEmbedLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    language: languageInputSchema,
    idempotencyKey: idempotencyKeyInputSchema,
    title: Type.String({ minLength: 1, maxLength: 500 }),
    resources: Type.Array(Type.Omit(embedResourceInputSchema, ["id"]), {
      minItems: 1,
      maxItems: 20,
    }),
  },
  { additionalProperties: false },
);

export const updateEmbedLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    title: Type.String({ minLength: 1, maxLength: 500 }),
    resources: Type.Array(embedResourceInputSchema, { maxItems: 20 }),
  },
  { additionalProperties: false },
);

export const createLiveTrainingLessonInputSchema = Type.Intersect([
  createLiveTrainingLessonSchema,
  Type.Object({ courseId: uuidInputSchema, idempotencyKey: idempotencyKeyInputSchema }),
]);

export const updateLiveTrainingLessonInputSchema = Type.Intersect([
  attachLiveTrainingLessonSchema,
  Type.Object({
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    expectedRevision: revisionInputSchema,
  }),
]);

export const listCourseCategoriesInputSchema = Type.Object(
  {
    language: languageInputSchema,
    query: Type.Optional(Type.String({ maxLength: 200 })),
    page: Type.Optional(Type.Integer({ minimum: 1 })),
  },
  { additionalProperties: false },
);

export const listCategoriesInputSchema = Type.Object(
  {
    language: categoryLanguageSchema,
    query: Type.Optional(Type.String({ maxLength: 200 })),
    page: Type.Optional(Type.Integer({ minimum: 1 })),
    pageSize: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
    sort: Type.Optional(sortCategoryFieldsOptions),
  },
  { additionalProperties: false },
);

export const getCategoryInputSchema = Type.Object(
  { categoryId: uuidInputSchema, language: categoryLanguageSchema },
  { additionalProperties: false },
);

export const createCategoryInputSchema = Type.Composite(
  [categoryCreateSchema, Type.Object({ idempotencyKey: idempotencyKeyInputSchema })],
  { additionalProperties: false },
);

export const updateCategoryInputSchema = Type.Object(
  {
    categoryId: uuidInputSchema,
    language: categoryLanguageSchema,
    title: Type.String({ minLength: 1 }),
    expectedRevision: revisionInputSchema,
  },
  { additionalProperties: false },
);

export const addCategoryLanguageInputSchema = Type.Object(
  {
    categoryId: uuidInputSchema,
    language: categoryLanguageSchema,
    expectedRevision: revisionInputSchema,
  },
  { additionalProperties: false },
);

export const removeCategoryLanguageInputSchema = Type.Object(
  {
    categoryId: uuidInputSchema,
    language: categoryLanguageSchema,
    confirmLanguage: categoryLanguageSchema,
    expectedRevision: revisionInputSchema,
  },
  { additionalProperties: false },
);

export const setCategoryBaseLanguageInputSchema = Type.Object(
  {
    categoryId: uuidInputSchema,
    baseLanguage: categoryLanguageSchema,
    expectedRevision: revisionInputSchema,
  },
  { additionalProperties: false },
);

export const deleteCategoryInputSchema = Type.Object(
  {
    categoryId: uuidInputSchema,
    language: categoryLanguageSchema,
    confirmTitle: Type.String({ minLength: 1 }),
    expectedRevision: revisionInputSchema,
  },
  { additionalProperties: false },
);

export const createCourseInputSchema = Type.Composite(
  [
    createCourseSchema,
    Type.Object({
      idempotencyKey: idempotencyKeyInputSchema,
      confirmPublish: Type.Optional(Type.Boolean()),
    }),
  ],
  { additionalProperties: false },
);

export const updateCourseInputSchema = Type.Composite(
  [
    updateCourseSchema,
    Type.Object({
      courseId: uuidInputSchema,
      language: languageInputSchema,
      expectedRevision: revisionInputSchema,
      confirmPublish: Type.Optional(Type.Boolean()),
    }),
  ],
  { additionalProperties: false },
);

export const updateCourseSettingsInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    lessonSequenceEnabled: Type.Optional(Type.Boolean()),
    quizFeedbackEnabled: Type.Optional(Type.Boolean()),
    videoCompletionTrackingEnabled: Type.Optional(Type.Boolean()),
    certificateFontColor: Type.Optional(Type.String()),
    certificateValidity: Type.Optional(Type.Union([certificateValiditySchema, Type.Null()])),
    applyValidityToExistingCertificates: Type.Optional(Type.Boolean()),
    removeCertificateSignature: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

export const addCourseLanguageInputSchema = Type.Object(
  { courseId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const removeCourseLanguageInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    language: languageInputSchema,
    confirmLanguage: languageInputSchema,
  },
  { additionalProperties: false },
);

export const createChapterInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    title: Type.String({ minLength: 1, maxLength: 500 }),
    idempotencyKey: idempotencyKeyInputSchema,
  },
  { additionalProperties: false },
);

export const updateChapterInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    title: Type.String({ minLength: 1, maxLength: 500 }),
  },
  { additionalProperties: false },
);

export const listLessonsInputSchema = Type.Object(
  { courseId: uuidInputSchema, chapterId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const getLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
  },
  { additionalProperties: false },
);

export const createContentLessonInputSchema = Type.Object(
  {
    idempotencyKey: idempotencyKeyInputSchema,
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    language: languageInputSchema,
    title: Type.String({ minLength: 1, maxLength: 500 }),
    description: Type.Optional(Type.String({ maxLength: 100000 })),
  },
  { additionalProperties: false },
);

export const updateContentLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    title: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
    description: Type.Optional(Type.String({ maxLength: 100000 })),
  },
  { additionalProperties: false },
);

export const deleteContentLessonInputSchema = Type.Object(
  {
    courseId: uuidInputSchema,
    chapterId: uuidInputSchema,
    lessonId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    confirmTitle: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export const listQaEntriesInputSchema = Type.Object(
  { language: languageInputSchema, page: Type.Optional(Type.Integer({ minimum: 1 })) },
  { additionalProperties: false },
);

export const getQaEntryInputSchema = Type.Object(
  { qaId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const createQaEntryInputSchema = Type.Object(
  {
    idempotencyKey: idempotencyKeyInputSchema,
    language: languageInputSchema,
    title: Type.String({ minLength: 1, maxLength: 500 }),
    description: Type.String({ minLength: 1, maxLength: 100000 }),
  },
  { additionalProperties: false },
);

export const updateQaEntryInputSchema = Type.Object(
  {
    qaId: uuidInputSchema,
    language: languageInputSchema,
    title: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
    description: Type.Optional(Type.String({ minLength: 1, maxLength: 100000 })),
  },
  { additionalProperties: false },
);

export const addQaLanguageInputSchema = Type.Object(
  { qaId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const removeQaLanguageInputSchema = Type.Object(
  { qaId: uuidInputSchema, language: languageInputSchema, confirmLanguage: languageInputSchema },
  { additionalProperties: false },
);

export const deleteQaEntryInputSchema = Type.Object(
  {
    qaId: uuidInputSchema,
    language: languageInputSchema,
    confirmTitle: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export const listArticleSectionsInputSchema = Type.Object(
  { language: languageInputSchema },
  { additionalProperties: false },
);

export const getArticleSectionInputSchema = Type.Object(
  { id: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const createArticleSectionInputSchema = Type.Object(
  { language: languageInputSchema, idempotencyKey: idempotencyKeyInputSchema },
  { additionalProperties: false },
);

export const updateArticleSectionInputSchema = Type.Object(
  {
    id: uuidInputSchema,
    language: languageInputSchema,
    title: Type.String({ minLength: 1, maxLength: 500 }),
  },
  { additionalProperties: false },
);

export const addArticleSectionLanguageInputSchema = Type.Object(
  { id: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const removeArticleSectionLanguageInputSchema = Type.Object(
  { id: uuidInputSchema, language: languageInputSchema, confirmLanguage: languageInputSchema },
  { additionalProperties: false },
);

export const deleteArticleSectionInputSchema = Type.Object(
  {
    id: uuidInputSchema,
    language: languageInputSchema,
    confirmTitle: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export const getArticleInputSchema = Type.Object(
  { id: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const createArticleInputSchema = Type.Object(
  {
    idempotencyKey: idempotencyKeyInputSchema,
    language: languageInputSchema,
    sectionId: uuidInputSchema,
  },
  { additionalProperties: false },
);

export const updateArticleInputSchema = Type.Object(
  {
    id: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    title: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
    summary: Type.Optional(Type.String({ maxLength: 20000 })),
    content: Type.Optional(Type.String({ maxLength: 200000 })),
    isPublic: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

export const addArticleLanguageInputSchema = Type.Object(
  { id: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const removeArticleLanguageInputSchema = Type.Object(
  { id: uuidInputSchema, language: languageInputSchema, confirmLanguage: languageInputSchema },
  { additionalProperties: false },
);

export const deleteArticleInputSchema = Type.Object(
  {
    id: uuidInputSchema,
    language: languageInputSchema,
    confirmTitle: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export const listNewsInputSchema = Type.Object(
  {
    language: languageInputSchema,
    status: Type.Optional(Type.Enum(NEWS_STATUS)),
    page: Type.Optional(Type.Integer({ minimum: 1 })),
  },
  { additionalProperties: false },
);

export const getNewsInputSchema = Type.Object(
  { id: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const createNewsInputSchema = Type.Object(
  { language: languageInputSchema, idempotencyKey: idempotencyKeyInputSchema },
  { additionalProperties: false },
);

export const updateNewsInputSchema = Type.Object(
  {
    id: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    title: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
    summary: Type.Optional(Type.String({ maxLength: 20000 })),
    content: Type.Optional(Type.String({ maxLength: 200000 })),
    isPublic: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

export const addNewsLanguageInputSchema = Type.Object(
  { id: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const removeNewsLanguageInputSchema = Type.Object(
  { id: uuidInputSchema, language: languageInputSchema, confirmLanguage: languageInputSchema },
  { additionalProperties: false },
);

export const deleteNewsInputSchema = Type.Object(
  {
    id: uuidInputSchema,
    language: languageInputSchema,
    confirmTitle: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);

export const listDevelopmentPathsInputSchema = Type.Object(
  {
    language: languageInputSchema,
    page: Type.Optional(Type.Integer({ minimum: 1 })),
    query: Type.Optional(Type.String({ maxLength: 200 })),
  },
  { additionalProperties: false },
);

export const getDevelopmentPathInputSchema = Type.Object(
  { pathId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const createDevelopmentPathInputSchema = Type.Composite(
  [
    Type.Pick(createLearningPathSchema, [
      "language",
      "title",
      "description",
      "status",
      "includesCertificate",
      "sequenceEnabled",
      "settings",
    ]),
    Type.Object({
      idempotencyKey: idempotencyKeyInputSchema,
      confirmPublish: Type.Optional(Type.Boolean()),
    }),
  ],
  { additionalProperties: false },
);

export const updateDevelopmentPathInputSchema = Type.Object(
  {
    pathId: uuidInputSchema,
    language: languageInputSchema,
    expectedRevision: revisionInputSchema,
    title: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
    description: Type.Optional(Type.String({ maxLength: 20000 })),
    sequenceEnabled: Type.Optional(Type.Boolean()),
    includesCertificate: Type.Optional(Type.Boolean()),
    settings: Type.Optional(updateLearningPathSettingsSchema),
  },
  { additionalProperties: false },
);

export const setDevelopmentPathStatusInputSchema = Type.Object(
  {
    pathId: uuidInputSchema,
    language: languageInputSchema,
    status: Type.Enum(LEARNING_PATH_STATUSES),
    expectedRevision: Type.String({ minLength: 1 }),
    confirmPublish: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

export const addDevelopmentPathLanguageInputSchema = Type.Object(
  { pathId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const listDevelopmentPathCoursesInputSchema = Type.Object(
  { pathId: uuidInputSchema, language: languageInputSchema },
  { additionalProperties: false },
);

export const addCoursesToDevelopmentPathInputSchema = Type.Object(
  {
    idempotencyKey: idempotencyKeyInputSchema,
    pathId: uuidInputSchema,
    courseIds: Type.Array(uuidInputSchema, { minItems: 1, maxItems: 50, uniqueItems: true }),
  },
  { additionalProperties: false },
);

export const reorderDevelopmentPathCoursesInputSchema = Type.Object(
  {
    pathId: uuidInputSchema,
    courseIds: Type.Array(uuidInputSchema, { minItems: 1, maxItems: 100, uniqueItems: true }),
  },
  { additionalProperties: false },
);

export const removeCourseFromDevelopmentPathInputSchema = Type.Object(
  { pathId: uuidInputSchema, courseId: uuidInputSchema, confirmCourseId: uuidInputSchema },
  { additionalProperties: false },
);

export const deleteDevelopmentPathInputSchema = Type.Object(
  {
    pathId: uuidInputSchema,
    language: languageInputSchema,
    confirmTitle: Type.String({ minLength: 1 }),
    expectedRevision: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false },
);
