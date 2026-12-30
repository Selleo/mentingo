import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { ENTITY_TYPES, type SupportedLanguages } from "@repo/shared";
import { match } from "ts-pattern";

import { AiService } from "src/ai/services/ai.service";
import { DatabasePg, type UUIDType } from "src/common";
import { CourseVersionService } from "src/course-versions/course-version.service";
import { CourseDurationService } from "src/courses/duration/course-duration.service";
import { CourseDurationRefreshRequestedEvent, CourseLanguageContentChangedEvent } from "src/events";
import { SearchIndexService } from "src/global-search/search-index.service";
import { AiJudgeConfigurationTranslationService } from "src/lesson/ai-judge-configuration/ai-judge-configuration-translation.service";
import { AiMentorLessonTranslationService } from "src/lesson/ai-mentor-configuration/services/ai-mentor-lesson-translation.service";
import { LESSON_TYPES } from "src/lesson/lesson.type";
import { AdminLessonService } from "src/lesson/services/adminLesson.service";
import { LocalizationService } from "src/localization/localization.service";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { BLANK_ANSWER_MARKER_REGEX } from "src/questions/fill-in-the-blanks.utils";
import { DB } from "src/storage/db/db.providers";
import {
  aiMentorLessons,
  assessmentFeedbackRanges,
  assessmentQuestionBlankAnswerSets,
  assessmentQuestionChoiceOptions,
  assessmentQuestionDragAndDropOptions,
  assessmentQuestionMatchingPairs,
  assessmentQuestions,
  assessmentQuestionScaleOptions,
  assessmentQuestionTrueFalseStatements,
  chapters,
  courses,
  lessons,
} from "src/storage/schema";

import { QUIZ_TRANSLATION_TARGET_TYPES } from "../course.constants";
import { MasterCourseService } from "../master-course/master-course.service";
import { CourseDetailService } from "../overview/course-detail.service";

import { CourseTranslationRepository } from "./course-translation.repository";

import type { CourseTranslationPlan } from "./course-translation-job.types";
import type { ContextualCourseTranslationType, CourseTranslationType } from "../types/course.types";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class CourseTranslationService {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly courseDetailService: CourseDetailService,
    private readonly courseTranslationRepository: CourseTranslationRepository,
    private readonly courseVersionService: CourseVersionService,
    private readonly localizationService: LocalizationService,
    private readonly aiService: AiService,
    private readonly aiMentorLessonTranslationService: AiMentorLessonTranslationService,
    private readonly aiJudgeConfigurationTranslationService: AiJudgeConfigurationTranslationService,
    private readonly masterCourseService: MasterCourseService,
    private readonly outboxPublisher: OutboxPublisher,
    private readonly adminLessonService: AdminLessonService,
    private readonly searchIndexService: SearchIndexService,
    private readonly courseDurationService: CourseDurationService,
  ) {}

  async createLanguage(
    courseId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    await this.masterCourseService.assertCourseContentEditable(courseId);
    return this.courseVersionService.runContentWrite({ courseId }, async () => {
      await this.adminLessonService.validateAccess(ENTITY_TYPES.COURSE, currentUser, courseId);

      const { baseLanguage, availableLocales } =
        await this.localizationService.getAuthoringBaseLanguage(courseId);
      if (availableLocales.includes(language)) {
        throw new BadRequestException("adminCourseView.createLanguage.alreadyExists");
      }

      await this.db.transaction(async (trx) => {
        await this.updateAuthoringLocales(courseId, [...availableLocales, language], trx);
        await this.courseTranslationRepository.initializeQuizLanguage(
          courseId,
          language,
          baseLanguage,
          trx,
        );
        await this.searchIndexService.refreshCourse(courseId, trx);
        await this.publishLanguageContentChanged(courseId, language, trx);
      });

      await this.courseDurationService.refreshCourseDurationEstimates(courseId);
    });
  }

  /** Removes a non-base language from the course and every piece of its content. */
  async deleteLanguage(
    courseId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    await this.masterCourseService.assertCourseContentEditable(courseId);
    return this.courseVersionService.runContentWrite({ courseId }, async () => {
      const { baseLanguage, availableLocales } =
        await this.localizationService.getAuthoringBaseLanguage(courseId);

      if (!availableLocales.includes(language) || baseLanguage === language) {
        throw new BadRequestException("adminCourseView.toast.invalidLanguageToDelete");
      }

      await this.adminLessonService.validateAccess(ENTITY_TYPES.COURSE, currentUser, courseId);

      await this.courseTranslationRepository.runInTransaction(async (trx) => {
        const lessonIds = await this.removeCourseContentInLanguage(courseId, language, trx);
        await this.removeCourseLanguage(
          courseId,
          { language, remainingLocales: availableLocales.filter((locale) => locale !== language) },
          trx,
        );
        await this.searchIndexService.refreshLessons(lessonIds, trx);
        await this.publishLanguageContentChanged(courseId, language, trx);
      });

      await this.courseDurationService.refreshCourseDurationEstimates(courseId);
    });
  }

  async hasMissingTranslations(
    courseId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    const course = await this.courseDetailService.getBetaCourseById(
      courseId,
      language,
      currentUser,
    );
    if (language === course.baseLanguage) return false;

    const baseCourse = await this.courseDetailService.getBetaCourseById(
      courseId,
      course.baseLanguage,
      currentUser,
    );

    const fieldTranslations = this.collectMissingFieldTranslations(
      courseId,
      course,
      baseCourse,
      true,
    );

    if (fieldTranslations.length) return true;

    const [quizTranslations, mentorTranslations, judgeTranslations] = await Promise.all([
      this.collectMissingQuizTranslations(courseId, language, course.baseLanguage),
      this.aiMentorLessonTranslationService.getMissingTranslations(
        courseId,
        language,
        course.baseLanguage,
      ),
      this.aiJudgeConfigurationTranslationService.getMissingTranslations(
        courseId,
        language,
        course.baseLanguage,
      ),
    ]);

    return Boolean(
      quizTranslations.length || mentorTranslations.length || judgeTranslations.length,
    );
  }

  async generateMissingTranslations(
    courseId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ) {
    const plan = await this.getTranslationPlan(courseId, language, currentUser);
    if (!plan.fields.length) {
      throw new BadRequestException({ message: "adminCourseView.toast.noMissingTranslations" });
    }

    const generatedChunks = await this.aiService.generateMissingTranslations(
      plan.fields,
      language,
      courseId,
    );
    await this.db.transaction((trx) =>
      this.applyTranslationPlan(courseId, language, plan, generatedChunks.flat(), trx),
    );
  }

  async getTranslationPlan(
    courseId: UUIDType,
    language: SupportedLanguages,
    currentUser: CurrentUserType,
  ): Promise<CourseTranslationPlan> {
    await this.masterCourseService.assertCourseContentEditable(courseId);
    await this.courseVersionService.assertContentWritable({ courseId });

    const { baseLanguage, availableLocales } =
      await this.localizationService.getAuthoringBaseLanguage(courseId);

    if (!availableLocales.includes(language) || baseLanguage === language) {
      throw new BadRequestException({ message: "adminCourseView.toast.languageNotSupported" });
    }

    const [course, baseCourse] = await Promise.all([
      this.courseDetailService.getBetaCourseById(courseId, language, currentUser),
      this.courseDetailService.getBetaCourseById(courseId, baseLanguage, currentUser),
    ]);

    const fieldTranslations = this.collectMissingFieldTranslationsWithContext(
      courseId,
      course,
      baseCourse,
    );

    const [quizTranslations, mentorTranslations, judgeTranslations] = await Promise.all([
      this.collectMissingQuizTranslations(courseId, language, baseLanguage),
      this.aiMentorLessonTranslationService.getMissingTranslations(
        courseId,
        language,
        baseLanguage,
      ),
      this.aiJudgeConfigurationTranslationService.getMissingTranslations(
        courseId,
        language,
        baseLanguage,
      ),
    ]);

    return {
      fields: [
        ...fieldTranslations,
        ...quizTranslations,
        ...mentorTranslations,
        ...judgeTranslations,
      ],
      quizLessonIds: baseCourse.chapters.flatMap((chapter) =>
        (chapter.lessons ?? [])
          .filter((lesson) => lesson.type === LESSON_TYPES.QUIZ)
          .map(({ id }) => id),
      ),
      baseLanguage,
    };
  }

  async applyTranslationPlan(
    courseId: UUIDType,
    language: SupportedLanguages,
    plan: CourseTranslationPlan,
    values: string[],
    trx: DatabasePg,
  ) {
    await this.courseVersionService.runContentWrite({ courseId }, async () => {
      if (plan.fields.length !== values.length) {
        throw new BadRequestException("adminCourseView.toast.mismatchContentLength");
      }
      for (const [index, { data: translation }] of plan.fields.entries()) {
        const translatedValue =
          translation.field === assessmentQuestions.prompt
            ? this.preserveBlankPromptMarkers(translation.base, values[index])
            : values[index];

        if (translation.quizTarget) {
          await this.persistQuizTranslation(translation, translatedValue, language, trx);
          continue;
        }

        await this.courseTranslationRepository.updateLocalizedField(
          translation,
          language,
          translatedValue,
          trx,
        );
      }

      await this.courseTranslationRepository.addAssessmentLocale(plan.quizLessonIds, language, trx);
      await this.outboxPublisher.publish(
        new CourseDurationRefreshRequestedEvent({ courseId }),
        trx,
      );
      await this.publishLanguageContentChanged(courseId, language, trx);
    });
  }

  private async collectMissingQuizTranslations(
    courseId: UUIDType,
    language: SupportedLanguages,
    baseLanguage: SupportedLanguages,
  ): Promise<ContextualCourseTranslationType[]> {
    const snapshot = await this.courseTranslationRepository.getQuizTranslationSnapshot(
      courseId,
      language,
      baseLanguage,
    );

    const questionById = new Map(snapshot.questions.map((question) => [question.id, question]));
    const translations: ContextualCourseTranslationType[] = [];

    const addTranslation = (data: CourseTranslationType, questionId: UUIDType) => {
      const question = questionById.get(questionId);
      translations.push({
        data,
        metadata: data.field.name,
        context: {
          courseTitle: question?.courseTitle || undefined,
          chapterTitle: question?.chapterTitle || undefined,
          lessonTitle: question?.lessonTitle || undefined,
          questionTitle: question?.questionTitle || undefined,
          questionDescription: question?.questionDescription || undefined,
        },
      });
    };

    for (const question of snapshot.questions) {
      if (question.translatedPrompt?.length || !question.basePrompt?.length) continue;
      addTranslation(
        {
          id: question.id,
          base: question.basePrompt,
          field: assessmentQuestions.prompt,
          idColumn: assessmentQuestions.id,
        },
        question.id,
      );
    }

    for (const question of snapshot.questions) {
      const feedbackTranslations = [
        {
          field: assessmentQuestions.correctFeedback,
          baseFeedback: question.baseCorrectFeedback,
          translatedFeedback: question.translatedCorrectFeedback,
        },
        {
          field: assessmentQuestions.incorrectFeedback,
          baseFeedback: question.baseIncorrectFeedback,
          translatedFeedback: question.translatedIncorrectFeedback,
        },
      ];

      for (const { field, baseFeedback, translatedFeedback } of feedbackTranslations) {
        if (translatedFeedback?.length || !baseFeedback?.length) continue;
        addTranslation(
          { id: question.id, base: baseFeedback, field, idColumn: assessmentQuestions.id },
          question.id,
        );
      }
    }

    const translatedChoiceKeys = new Set(
      snapshot.choiceOptions
        .filter((option) => option.language === language && option.label.length)
        .map((option) => `${option.questionId}:${option.displayOrder}`),
    );

    for (const option of snapshot.choiceOptions.filter(
      (option) => option.language === baseLanguage,
    )) {
      if (translatedChoiceKeys.has(`${option.questionId}:${option.displayOrder}`)) continue;
      addTranslation(
        {
          id: option.id,
          base: option.label,
          field: assessmentQuestionChoiceOptions.label,
          idColumn: assessmentQuestionChoiceOptions.id,
          quizTarget: {
            type: QUIZ_TRANSLATION_TARGET_TYPES.CHOICE_OPTION,
            questionId: option.questionId,
            displayOrder: option.displayOrder,
            isCorrect: option.isCorrect,
          },
        },
        option.questionId,
      );
    }

    const translatedChoiceFeedbackKeys = new Set(
      snapshot.choiceOptions
        .filter((option) => option.language === language && option.feedback?.length)
        .map((option) => `${option.questionId}:${option.displayOrder}`),
    );

    for (const option of snapshot.choiceOptions.filter(
      (option) => option.language === baseLanguage && option.feedback?.length,
    )) {
      if (translatedChoiceFeedbackKeys.has(`${option.questionId}:${option.displayOrder}`)) continue;
      addTranslation(
        {
          id: option.id,
          base: option.feedback ?? "",
          field: assessmentQuestionChoiceOptions.feedback,
          idColumn: assessmentQuestionChoiceOptions.id,
          quizTarget: {
            type: QUIZ_TRANSLATION_TARGET_TYPES.CHOICE_OPTION_FEEDBACK,
            questionId: option.questionId,
            displayOrder: option.displayOrder,
            isCorrect: option.isCorrect,
          },
        },
        option.questionId,
      );
    }

    const translatedStatements = new Map(
      snapshot.trueFalseStatements
        .filter((statement) => statement.language === language)
        .map((statement) => [`${statement.questionId}:${statement.displayOrder}`, statement]),
    );

    for (const statement of snapshot.trueFalseStatements.filter(
      (statement) => statement.language === baseLanguage,
    )) {
      const translated = translatedStatements.get(
        `${statement.questionId}:${statement.displayOrder}`,
      );
      for (const side of ["statement", "feedback"] as const) {
        const base = statement[side];
        if (!base || translated?.[side]?.length) continue;
        addTranslation(
          {
            id: statement.id,
            base,
            field: assessmentQuestionTrueFalseStatements[side],
            idColumn: assessmentQuestionTrueFalseStatements.id,
            quizTarget: {
              type: QUIZ_TRANSLATION_TARGET_TYPES.TRUE_FALSE_STATEMENT,
              questionId: statement.questionId,
              displayOrder: statement.displayOrder,
              correctValue: statement.correctValue,
              side,
            },
          },
          statement.questionId,
        );
      }
    }

    for (const option of snapshot.scaleOptions) {
      if (option.translatedLabel?.length || !option.baseLabel?.length) continue;
      addTranslation(
        {
          id: option.id,
          base: option.baseLabel,
          field: assessmentQuestionScaleOptions.label,
          idColumn: assessmentQuestionScaleOptions.id,
        },
        option.questionId,
      );
    }

    for (const range of snapshot.feedbackRanges) {
      if (range.translatedMessage?.length || !range.baseMessage?.length) continue;
      translations.push({
        data: {
          id: range.id,
          base: range.baseMessage,
          field: assessmentFeedbackRanges.message,
          idColumn: assessmentFeedbackRanges.id,
        },
        metadata: assessmentFeedbackRanges.message.name,
        context: {
          courseTitle: range.courseTitle || undefined,
          chapterTitle: range.chapterTitle || undefined,
          lessonTitle: range.lessonTitle || undefined,
        },
      });
    }

    const translatedDragOptionKeys = new Set(
      snapshot.dragAndDropOptions
        .filter((option) => option.language === language && option.label.length)
        .map((option) => `${option.questionId}:${option.displayOrder}`),
    );

    for (const option of snapshot.dragAndDropOptions.filter(
      (option) => option.language === baseLanguage,
    )) {
      if (translatedDragOptionKeys.has(`${option.questionId}:${option.displayOrder}`)) continue;
      addTranslation(
        {
          id: option.id,
          base: option.label,
          field: assessmentQuestionDragAndDropOptions.label,
          idColumn: assessmentQuestionDragAndDropOptions.id,
          quizTarget: {
            type: QUIZ_TRANSLATION_TARGET_TYPES.DRAG_AND_DROP_OPTION,
            questionId: option.questionId,
            displayOrder: option.displayOrder,
            targetBlankId: option.targetBlankId,
          },
        },
        option.questionId,
      );
    }

    const translatedMatchingPairs = new Map(
      snapshot.matchingPairs
        .filter((pair) => pair.language === language)
        .map((pair) => [`${pair.questionId}:${pair.displayOrder}`, pair]),
    );

    for (const pair of snapshot.matchingPairs.filter((pair) => pair.language === baseLanguage)) {
      const translatedPair = translatedMatchingPairs.get(`${pair.questionId}:${pair.displayOrder}`);

      for (const side of ["prompt", "match", "feedback"] as const) {
        const base = pair[side];
        if (!base || translatedPair?.[side]?.length) continue;
        addTranslation(
          {
            id: pair.id,
            base,
            field: assessmentQuestionMatchingPairs[side],
            idColumn: assessmentQuestionMatchingPairs.id,
            quizTarget: {
              type: QUIZ_TRANSLATION_TARGET_TYPES.MATCHING_PAIR,
              questionId: pair.questionId,
              displayOrder: pair.displayOrder,
              side,
            },
          },
          pair.questionId,
        );
      }
    }

    const translatedAnswerSetIds = new Set(
      snapshot.answerSets
        .filter((answerSet) => answerSet.language === language && answerSet.preferredAnswer.length)
        .map(({ blankId }) => blankId),
    );

    for (const answerSet of snapshot.answerSets.filter(
      (answerSet) => answerSet.language === baseLanguage,
    )) {
      if (translatedAnswerSetIds.has(answerSet.blankId)) continue;
      addTranslation(
        {
          id: answerSet.blankId,
          base: answerSet.preferredAnswer,
          field: assessmentQuestionBlankAnswerSets.preferredAnswer,
          idColumn: assessmentQuestionBlankAnswerSets.blankId,
          quizTarget: {
            type: QUIZ_TRANSLATION_TARGET_TYPES.BLANK_ANSWER_SET,
            blankId: answerSet.blankId,
          },
        },
        answerSet.questionId,
      );
    }

    return translations;
  }

  private *translationCandidates(
    courseId: UUIDType,
    course: Awaited<ReturnType<CourseDetailService["getBetaCourseById"]>>,
    baseCourse?: Awaited<ReturnType<CourseDetailService["getBetaCourseById"]>>,
  ): Generator<{
    id: string | undefined;
    hasValue: boolean;
    baseValue: string | null | undefined;
    field: AnyPgColumn;
    idColumn: AnyPgColumn;
    storageType?: CourseTranslationType["storageType"];
  }> {
    yield {
      id: courseId,
      hasValue: Boolean(course.title?.length),
      baseValue: baseCourse?.title,
      field: courses.title,
      idColumn: courses.id,
    };
    yield {
      id: courseId,
      hasValue: Boolean(course.description?.length),
      baseValue: baseCourse?.description,
      field: courses.description,
      idColumn: courses.id,
    };

    const baseChapterMap = new Map(
      (baseCourse?.chapters ?? []).map((chapter) => [chapter.id, chapter]),
    );

    for (const chapter of course.chapters) {
      const baseChapter = baseChapterMap.get(chapter.id);
      yield {
        id: chapter.id,
        hasValue: Boolean(chapter.title?.length),
        baseValue: baseChapter?.title,
        field: chapters.title,
        idColumn: chapters.id,
      };

      const baseLessonMap = new Map(
        (baseChapter?.lessons ?? []).map((lesson) => [lesson.id, lesson]),
      );
      for (const lesson of chapter.lessons ?? []) {
        const baseLesson = baseLessonMap.get(lesson.id);
        yield {
          id: lesson.id,
          hasValue: Boolean(lesson.title?.length),
          baseValue: baseLesson?.title,
          field: lessons.title,
          idColumn: lessons.id,
        };
        yield {
          id: lesson.id,
          hasValue: Boolean(lesson.description?.length),
          baseValue: baseLesson?.description,
          field: lessons.description,
          idColumn: lessons.id,
        };
        if (lesson.type === LESSON_TYPES.AI_MENTOR) {
          yield {
            id: lesson.id,
            hasValue: Boolean(lesson.aiMentor?.name?.length),
            baseValue: baseLesson?.aiMentor?.name,
            field: aiMentorLessons.name,
            idColumn: aiMentorLessons.lessonId,
          };
        }
        if (lesson.type !== LESSON_TYPES.QUIZ || !lesson.questions?.length) continue;

        const baseQuestionMap = new Map(
          (baseLesson?.questions ?? []).map((question) => [question.id, question]),
        );
        for (const question of lesson.questions) {
          const baseQuestion = baseQuestionMap.get(question.id);
          yield {
            id: question.id,
            hasValue: Boolean(question.title?.length),
            baseValue: baseQuestion?.title,
            field: assessmentQuestions.title,
            idColumn: assessmentQuestions.id,
          };
          yield {
            id: question.id,
            hasValue: Boolean(question.description?.length),
            baseValue: baseQuestion?.description,
            field: assessmentQuestions.description,
            idColumn: assessmentQuestions.id,
          };
        }
      }
    }
  }

  private collectMissingFieldTranslations(
    courseId: UUIDType,
    course: Awaited<ReturnType<CourseDetailService["getBetaCourseById"]>>,
    baseCourse?: Awaited<ReturnType<CourseDetailService["getBetaCourseById"]>>,
    earlyReturn = false,
  ) {
    const translations: CourseTranslationType[] = [];
    for (const candidate of this.translationCandidates(courseId, course, baseCourse)) {
      if (candidate.hasValue || !candidate.id || !candidate.baseValue?.length) continue;
      translations.push({
        id: candidate.id,
        base: candidate.baseValue,
        field: candidate.field,
        idColumn: candidate.idColumn,
        storageType: candidate.storageType,
      });
      if (earlyReturn) break;
    }
    return translations;
  }

  private collectMissingFieldTranslationsWithContext(
    courseId: UUIDType,
    course: Awaited<ReturnType<CourseDetailService["getBetaCourseById"]>>,
    baseCourse: Awaited<ReturnType<CourseDetailService["getBetaCourseById"]>>,
  ): ContextualCourseTranslationType[] {
    const translations = this.collectMissingFieldTranslations(courseId, course, baseCourse);
    const chapterById = new Map(baseCourse.chapters.map((chapter) => [chapter.id, chapter]));
    const lessonById = new Map(
      baseCourse.chapters.flatMap((chapter) =>
        (chapter.lessons ?? []).map((lesson) => [lesson.id, { chapter, lesson }] as const),
      ),
    );
    const questionById = new Map(
      baseCourse.chapters.flatMap((chapter) =>
        (chapter.lessons ?? []).flatMap((lesson) =>
          (lesson.questions ?? []).map(
            (question) => [question.id, { chapter, lesson, question }] as const,
          ),
        ),
      ),
    );

    return translations.map((data) => {
      const chapter = chapterById.get(data.id as UUIDType);
      const lessonContext = lessonById.get(data.id as UUIDType);
      const questionContext = questionById.get(data.id as UUIDType);
      return {
        data,
        metadata: data.field.name,
        context: {
          courseTitle: baseCourse.title,
          chapterTitle:
            chapter?.title ?? lessonContext?.chapter.title ?? questionContext?.chapter.title,
          lessonTitle: lessonContext?.lesson.title ?? questionContext?.lesson.title,
          lessonDescription:
            lessonContext?.lesson.description ?? questionContext?.lesson.description ?? undefined,
          questionTitle: questionContext?.question.title,
          questionDescription: questionContext?.question.description ?? undefined,
          questionOptions: questionContext?.question.options
            ?.map((option) => option.optionText || option.matchedWord)
            .filter(Boolean)
            .join("\n"),
        },
      };
    });
  }

  private preserveBlankPromptMarkers(sourcePrompt: string, translatedPrompt: string) {
    const sourceMarkerIds = Array.from(
      sourcePrompt.matchAll(BLANK_ANSWER_MARKER_REGEX),
      (match) => match[1],
    );
    if (!sourceMarkerIds.length) return translatedPrompt;

    const translatedMarkers = Array.from(translatedPrompt.matchAll(BLANK_ANSWER_MARKER_REGEX));
    if (translatedMarkers.length !== sourceMarkerIds.length) {
      throw new BadRequestException("adminCourseView.toast.mismatchContentLength");
    }

    let markerIndex = 0;
    return translatedPrompt.replace(
      BLANK_ANSWER_MARKER_REGEX,
      () => `<blank-answer-${sourceMarkerIds[markerIndex++]}>`,
    );
  }

  private persistQuizTranslation(
    translation: CourseTranslationType,
    translatedValue: string,
    language: SupportedLanguages,
    db: DatabasePg,
  ) {
    const target = translation.quizTarget;

    if (!target) return;

    return match(target)
      .with({ type: QUIZ_TRANSLATION_TARGET_TYPES.CHOICE_OPTION }, (option) =>
        this.courseTranslationRepository.upsertChoiceOption(option, language, translatedValue, db),
      )
      .with({ type: QUIZ_TRANSLATION_TARGET_TYPES.CHOICE_OPTION_FEEDBACK }, (option) =>
        this.courseTranslationRepository.upsertChoiceOptionFeedback(
          option,
          language,
          translatedValue,
          db,
        ),
      )
      .with({ type: QUIZ_TRANSLATION_TARGET_TYPES.TRUE_FALSE_STATEMENT }, (statement) =>
        this.courseTranslationRepository.upsertTrueFalseStatement(
          statement,
          language,
          translatedValue,
          db,
        ),
      )
      .with({ type: QUIZ_TRANSLATION_TARGET_TYPES.DRAG_AND_DROP_OPTION }, (option) =>
        this.courseTranslationRepository.upsertDragAndDropOption(
          option,
          language,
          translatedValue,
          db,
        ),
      )
      .with({ type: QUIZ_TRANSLATION_TARGET_TYPES.MATCHING_PAIR }, (pair) =>
        this.courseTranslationRepository.upsertMatchingPair(pair, language, translatedValue, db),
      )
      .with({ type: QUIZ_TRANSLATION_TARGET_TYPES.BLANK_ANSWER_SET }, (answerSet) =>
        this.courseTranslationRepository.upsertBlankAnswerSet(
          answerSet,
          language,
          translatedValue,
          db,
        ),
      )
      .exhaustive();
  }

  private async removeCourseContentInLanguage(
    courseId: UUIDType,
    language: SupportedLanguages,
    trx: DatabasePg,
  ) {
    const chapterIds = await this.courseTranslationRepository.findCourseChapterIds(courseId, trx);
    const lessonIds = await this.courseTranslationRepository.findLessonIdsByChapterIds(
      chapterIds,
      trx,
    );
    const questionIds = await this.courseTranslationRepository.findAssessmentQuestionIdsByLessonIds(
      lessonIds,
      trx,
    );

    await this.courseTranslationRepository.removeChapterTitleTranslations(
      chapterIds,
      language,
      trx,
    );
    await this.courseTranslationRepository.removeLessonTranslations(lessonIds, language, trx);
    await this.removeAiMentorContentInLanguage(lessonIds, language, trx);
    await this.courseTranslationRepository.removeAssessmentQuestionTranslations(
      questionIds,
      language,
      trx,
    );
    await this.courseTranslationRepository.deleteChoiceOptionsInLanguage(
      questionIds,
      language,
      trx,
    );
    await this.courseTranslationRepository.deleteMatchingPairsInLanguage(
      questionIds,
      language,
      trx,
    );

    return lessonIds;
  }

  /** Copies of a shared course follow the change once it lands in the published version. */
  private async publishLanguageContentChanged(
    courseId: UUIDType,
    language: SupportedLanguages,
    trx: DatabasePg,
  ) {
    await this.outboxPublisher.publish(
      new CourseLanguageContentChangedEvent({
        courseId,
        courseVersionId: await this.courseVersionService.getAuthoringVersionId(courseId, trx),
        language,
      }),
      trx,
    );
  }

  /**
   * Languages change where editors work: in the draft, which learners get on publish, or on the
   * course itself when there is no draft.
   */
  private async updateAuthoringLocales(
    courseId: UUIDType,
    availableLocales: SupportedLanguages[],
    trx: DatabasePg,
  ) {
    if (await this.courseVersionService.updateDraftLocales(courseId, availableLocales, trx)) return;

    await this.courseTranslationRepository.updateCourseAvailableLocales(
      courseId,
      availableLocales,
      trx,
    );
  }

  /** The course's own texts in the language go now, or when the draft without it is published. */
  private async removeCourseLanguage(
    courseId: UUIDType,
    {
      language,
      remainingLocales,
    }: { language: SupportedLanguages; remainingLocales: SupportedLanguages[] },
    trx: DatabasePg,
  ) {
    if (await this.courseVersionService.updateDraftLocales(courseId, remainingLocales, trx)) return;

    await this.courseTranslationRepository.removeCourseTranslation(courseId, language, trx);
    await this.searchIndexService.refreshCourse(courseId, trx);
  }

  private async removeAiMentorContentInLanguage(
    lessonIds: UUIDType[],
    language: SupportedLanguages,
    trx: DatabasePg,
  ) {
    await this.courseTranslationRepository.removeAiMentorLessonNameTranslations(
      lessonIds,
      language,
      trx,
    );
    await this.courseTranslationRepository.removeAiMentorConfigurationTranslations(
      lessonIds,
      language,
      trx,
    );
    await this.courseTranslationRepository.removeAiMentorTeacherConfigurationTranslations(
      lessonIds,
      language,
      trx,
    );
    await this.courseTranslationRepository.removeAiMentorRoleplayConfigurationTranslations(
      lessonIds,
      language,
      trx,
    );

    const aiJudgeConfigurationIds =
      await this.courseTranslationRepository.findAiJudgeConfigurationIdsByLessonIds(lessonIds, trx);
    const aiJudgeCriterionIds = await this.courseTranslationRepository.findAiJudgeCriterionIds(
      aiJudgeConfigurationIds,
      trx,
    );

    await this.courseTranslationRepository.removeAiJudgeConfigurationTranslations(
      aiJudgeConfigurationIds,
      language,
      trx,
    );
    await this.courseTranslationRepository.removeAiJudgeCriterionTranslations(
      aiJudgeCriterionIds,
      language,
      trx,
    );
    await this.courseTranslationRepository.removeAiJudgeScoreGuidanceTranslations(
      aiJudgeCriterionIds,
      language,
      trx,
    );
    await this.courseTranslationRepository.removeAiJudgeBlockingErrorTranslations(
      aiJudgeConfigurationIds,
      language,
      trx,
    );
  }
}
