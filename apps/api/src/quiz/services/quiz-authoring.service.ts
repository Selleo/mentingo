import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  ASSESSMENT_ATTEMPT_LIMIT_MODES,
  ASSESSMENT_FEEDBACK_MODES,
  ASSESSMENT_ORDER_MODES,
  ASSESSMENT_TIME_LIMIT_MINUTES,
  ASSESSMENT_QUESTION_TYPES,
  ENTITY_TYPES,
  LESSON_TYPES,
  type SupportedLanguages,
} from "@repo/shared";
import { lookup } from "mime-types";

import { RESOURCE_RELATIONSHIP_TYPES } from "src/file/file.constants";
import { FileService } from "src/file/file.service";
import { MAX_LESSON_TITLE_LENGTH } from "src/lesson/repositories/lesson.constants";
import { LocalizationService } from "src/localization/localization.service";
import { ENTITY_TYPE } from "src/localization/localization.types";

import { mapLegacyQuizAuthoringInput } from "../mappers/legacy-to-quiz-authoring.mapper";
import {
  mergeLessonQuizQuestions,
  preserveExistingQuizAuthoringIds,
} from "../mappers/quiz-authoring-identity.mapper";
import { filterItemsByQuestionId, getBlankMarkerIds } from "../mappers/quiz-authoring-mapper.utils";
import { mapLocalizedQuizAuthoringReadModelToLegacy } from "../mappers/quiz-authoring-to-legacy.mapper";
import { QuizAuthoringRepository } from "../repositories/quiz-authoring.repository";
import {
  hasValidMatchingPairs,
  validateCanonicalQuizQuestions,
} from "../validators/canonical-quiz-authoring.validator";
import { validateFeedbackRanges } from "../validators/quiz-feedback-range.validator";

import { QuizAuthoringPersistenceService } from "./quiz-authoring-persistence.service";

import type {
  PromptImageRow,
  QuestionImageResourceRow,
  QuizAuthoringFeedbackRange,
  QuizAuthoringRows,
  QuizAuthoringInput,
  QuizAuthoringQuestion,
  QuizAuthoringLocalizedReadModel,
  QuizLessonCreateData,
} from "../types/quiz-authoring.types";
import type { UUIDType } from "src/common";
import type {
  AdminLessonWithContentSchema,
  CreateQuizLessonBody,
  UpdateQuizLessonBody,
} from "src/lesson/lesson.schema";

const orderBlanksByPrompt = <Blank extends { id: UUIDType }>(prompt: string, blanks: Blank[]) => {
  const blanksById = new Map(blanks.map((blank) => [blank.id, blank]));
  const promptBlankIds = getBlankMarkerIds(prompt);
  const orderedBlanks = promptBlankIds
    .map((blankId) => blanksById.get(blankId))
    .filter((blank): blank is Blank => Boolean(blank));
  const orderedBlankIds = new Set(orderedBlanks.map((blank) => blank.id));

  return [...orderedBlanks, ...blanks.filter((blank) => !orderedBlankIds.has(blank.id))];
};

@Injectable()
export class QuizAuthoringService {
  constructor(
    private readonly quizAuthoringRepository: QuizAuthoringRepository,
    private readonly quizAuthoringPersistenceService: QuizAuthoringPersistenceService,
    private readonly localizationService: LocalizationService,
    private readonly fileService: FileService,
  ) {}

  /** Canonical authoring entry; shares manual validation and the current transaction context. */
  async saveCanonicalLesson(input: QuizAuthoringInput, lessonId?: UUIDType) {
    const issues = validateCanonicalQuizQuestions(input.questions ?? []);
    if (issues.length)
      throw new BadRequestException({
        message: "courseAuthoring.errors.invalidAssessment",
        issues,
      });
    this.validateQuizAuthoringInput(input, {
      requireChapterId: !lessonId,
      requireQuestions: true,
    });
    if (lessonId) {
      const existingQuiz = await this.getQuizLessonForAuthoring(lessonId, input.language);
      if (!existingQuiz) throw new NotFoundException("adminCourseView.errors.notFound.lesson");
      // shortcut: Luma cannot read or write matching questions, so a Luma update would delete them; drop with #2172.
      if (
        existingQuiz.questions.some(
          ({ questionType }) => questionType === ASSESSMENT_QUESTION_TYPES.MATCHING,
        )
      )
        throw new BadRequestException("courseAuthoring.errors.matchingQuestionUnsupported");
      if (!existingQuiz.assessment.availableLocales.includes(input.language)) {
        throw new BadRequestException("adminCourseView.toast.languageNotSupported");
      }
      const existingQuestions = existingQuiz.questions;
      this.validateTranslatedSave({ ...input, questions: input.questions ?? [] }, existingQuiz);
      const assessment = this.toAssessmentData(input);
      const questions = preserveExistingQuizAuthoringIds(input.questions ?? [], existingQuestions);
      const assessmentRow = await this.quizAuthoringPersistenceService.updateQuizLesson({
        lessonId,
        lesson: {
          language: input.language,
          title: input.title,
          description: input.description,
          thresholdScore: input.thresholdScore,
          attemptsLimit: input.attemptsLimit,
          quizCooldownInHours: input.quizCooldownInHours,
        },
        assessment: {
          passingScorePercentage: assessment.passingScorePercentage,
          attemptLimitMode: assessment.attemptLimitMode,
          maximumAttempts: assessment.maximumAttempts,
          attemptCooldown: assessment.attemptCooldown,
          ...(input.timeLimitMinutes === undefined
            ? {}
            : { timeLimitMinutes: input.timeLimitMinutes }),
          feedbackMode: input.feedbackMode,
          questionOrderMode: input.questionOrderMode,
          answerOptionOrderMode: input.answerOptionOrderMode,
        },
        feedbackRanges: input.feedbackRanges,
        questions,
      });
      if (!assessmentRow) throw new NotFoundException("adminCourseView.errors.notFound.lesson");
      await this.createPromptImageResources(questions);
      return assessmentRow;
    }
    if (!input.chapterId)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
    const lesson = await this.quizAuthoringPersistenceService.createQuizLesson({
      language: input.language,
      lesson: {
        chapterId: input.chapterId,
        type: LESSON_TYPES.QUIZ,
        title: input.title,
        description: input.description ?? null,
        thresholdScore: input.thresholdScore,
        attemptsLimit: input.attemptsLimit,
        quizCooldownInHours: input.quizCooldownInHours,
        displayOrder: input.displayOrder,
      },
      assessment: this.toAssessmentData(input),
      feedbackRanges: input.feedbackRanges ?? [],
      questions: input.questions ?? [],
    });
    await this.createPromptImageResources(input.questions ?? []);
    return lesson;
  }

  async createQuizLesson(input: CreateQuizLessonBody) {
    const { language } = await this.localizationService.getBaseLanguage(
      ENTITY_TYPE.CHAPTER,
      input.chapterId,
    );
    const quizAuthoringInput = mapLegacyQuizAuthoringInput(input, undefined, language);

    this.validateQuizAuthoringInput(quizAuthoringInput, {
      requireChapterId: true,
      requireQuestions: true,
    });

    if (!quizAuthoringInput.chapterId)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");

    const lesson = {
      chapterId: quizAuthoringInput.chapterId,
      type: LESSON_TYPES.QUIZ,
      title: quizAuthoringInput.title,
      description: quizAuthoringInput.description ?? null,
      thresholdScore: quizAuthoringInput.thresholdScore,
      attemptsLimit: quizAuthoringInput.attemptsLimit,
      quizCooldownInHours: quizAuthoringInput.quizCooldownInHours,
      displayOrder: quizAuthoringInput.displayOrder,
    };

    const createdLesson = await this.quizAuthoringPersistenceService.createQuizLesson({
      language: quizAuthoringInput.language,
      lesson,
      assessment: this.toAssessmentData(quizAuthoringInput),
      feedbackRanges: quizAuthoringInput.feedbackRanges ?? [],
      questions: quizAuthoringInput.questions ?? [],
    });
    await this.createPromptImageResources(quizAuthoringInput.questions ?? []);

    return createdLesson;
  }

  async updateQuizLesson(lessonId: UUIDType, input: UpdateQuizLessonBody) {
    const mappedQuizAuthoringInput = mapLegacyQuizAuthoringInput(input, lessonId);

    const existingQuizAuthoringRows = await this.getQuizAuthoringRows(
      lessonId,
      mappedQuizAuthoringInput.language,
    );

    if (
      existingQuizAuthoringRows &&
      !existingQuizAuthoringRows.assessment.availableLocales.includes(
        mappedQuizAuthoringInput.language,
      )
    ) {
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
    }

    const existingQuiz = existingQuizAuthoringRows
      ? this.mapQuizAuthoringRows(existingQuizAuthoringRows)
      : null;
    const existingQuestions = existingQuiz?.questions ?? [];

    if (existingQuiz) this.validateTranslatedSave(mappedQuizAuthoringInput, existingQuiz);

    const quizAuthoringInput =
      input.questions !== undefined
        ? {
            ...mappedQuizAuthoringInput,
            questions: mergeLessonQuizQuestions(
              mappedQuizAuthoringInput.questions ?? [],
              existingQuestions,
            ),
          }
        : mappedQuizAuthoringInput;

    this.validateQuizAuthoringInput(quizAuthoringInput, {
      requireChapterId: false,
      requireQuestions: false,
    });

    if (input.quizCooldownInHours !== undefined && input.attemptsLimit === undefined)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");

    const attemptLimitUpdate = this.getAttemptLimitUpdate(input);

    const data = {
      lessonId,
      lesson: {
        language: quizAuthoringInput.language,
        ...(input.title === undefined ? {} : { title: input.title }),
        ...(input.description === undefined ? {} : { description: input.description }),
        ...(input.thresholdScore === undefined ? {} : { thresholdScore: input.thresholdScore }),
        ...this.getLessonAttemptLimitUpdate(input),
        ...(input.quizCooldownInHours === undefined || input.attemptsLimit === null
          ? {}
          : { quizCooldownInHours: input.quizCooldownInHours }),
      },
      assessment: {
        ...(input.thresholdScore === undefined
          ? {}
          : { passingScorePercentage: String(input.thresholdScore) }),
        ...attemptLimitUpdate,
        ...(input.timeLimitMinutes === undefined
          ? {}
          : { timeLimitMinutes: input.timeLimitMinutes }),
        feedbackMode: input.feedbackMode,
        questionOrderMode: input.questionOrderMode,
        answerOptionOrderMode: input.answerOptionOrderMode,
      },
      feedbackRanges: quizAuthoringInput.feedbackRanges,
      ...(input.questions === undefined ? {} : { questions: quizAuthoringInput.questions ?? [] }),
    };

    const lesson = await this.quizAuthoringPersistenceService.updateQuizLesson(data);
    if (!lesson) throw new NotFoundException("adminCourseView.errors.notFound.lesson");
    await this.createPromptImageResources(quizAuthoringInput.questions ?? []);

    return lesson;
  }

  private async createPromptImageResources(questions: QuizAuthoringQuestion[]) {
    for (const question of questions.filter(({ photoS3Key }) => photoS3Key)) {
      const reference = question.photoS3Key;

      if (!reference) continue;

      await this.fileService.createResourceForEntity({
        reference,
        contentType: lookup(reference) || "application/octet-stream",
        entityId: question.id,
        entityType: ENTITY_TYPES.ASSESSMENT_QUESTION,
        relationshipType: RESOURCE_RELATIONSHIP_TYPES.PROMPT_IMAGE,
        reuseExisting: true,
      });
    }
  }

  /** Lists the image resources attached to the given questions as their prompt images. */
  async getQuestionPromptImages(questionIds: UUIDType[]): Promise<PromptImageRow[]> {
    return this.quizAuthoringRepository.findPromptImages(questionIds);
  }

  /** Reads tenant-visible resources that a caller proposes as question images. */
  async getQuestionImageResources(resourceIds: UUIDType[]): Promise<QuestionImageResourceRow[]> {
    return this.quizAuthoringRepository.findQuestionImageResources(resourceIds);
  }

  async getQuizLessonForAuthoring(
    lessonId: UUIDType,
    requestedLanguage?: SupportedLanguages,
  ): Promise<QuizAuthoringLocalizedReadModel | null> {
    const { language } = await this.localizationService.getBaseLanguage(
      ENTITY_TYPE.LESSON,
      lessonId,
      requestedLanguage,
    );
    const rows = await this.getQuizAuthoringRows(lessonId, language);
    if (!rows) return null;

    return this.mapQuizAuthoringRows(rows);
  }

  async getLegacyQuizLessonForAuthoring(
    lessonId: UUIDType,
    language?: SupportedLanguages,
  ): Promise<AdminLessonWithContentSchema | null> {
    const { language: resolvedLanguage } = await this.localizationService.getBaseLanguage(
      ENTITY_TYPE.LESSON,
      lessonId,
      language,
    );
    const authoringModel = await this.getQuizLessonForAuthoring(lessonId, resolvedLanguage);
    if (!authoringModel) return null;

    return mapLocalizedQuizAuthoringReadModelToLegacy(authoringModel);
  }

  private async getQuizAuthoringRows(
    lessonId: UUIDType,
    language: SupportedLanguages,
  ): Promise<QuizAuthoringRows | null> {
    const lesson = await this.quizAuthoringRepository.findLesson(lessonId, language);
    const assessment = await this.quizAuthoringRepository.findAssessmentByLessonId(lessonId);
    if (!lesson || !assessment) return null;

    const questions = await this.quizAuthoringRepository.findQuestions(assessment.id, language);
    const questionIds = questions.map(({ id }) => id);

    const [
      choiceOptions,
      trueFalseStatements,
      scaleOptions,
      openTextSettings,
      blanks,
      dragOptions,
      matchingPairs,
    ] = await Promise.all([
      this.quizAuthoringRepository.findChoiceOptions(questionIds, language),
      this.quizAuthoringRepository.findTrueFalseStatements(questionIds, language),
      this.quizAuthoringRepository.findScaleOptions(questionIds, language),
      this.quizAuthoringRepository.findOpenTextSettings(questionIds),
      this.quizAuthoringRepository.findBlanks(questionIds),
      this.quizAuthoringRepository.findDragAndDropOptions(questionIds, language),
      this.quizAuthoringRepository.findMatchingPairs(questionIds, language),
    ]);

    const blankIds = blanks.map(({ id }) => id);

    const [answerSets, promptImages, feedbackRanges] = await Promise.all([
      this.quizAuthoringRepository.findBlankAnswerSets(blankIds, language),
      this.quizAuthoringRepository.findPromptImages(questionIds),
      this.quizAuthoringRepository.findFeedbackRanges(assessment.id, language),
    ]);

    return {
      lesson,
      assessment,
      questions,
      choiceOptions,
      trueFalseStatements,
      scaleOptions,
      feedbackRanges,
      openTextSettings,
      blanks,
      answerSets,
      dragOptions,
      matchingPairs,
      promptImages,
    };
  }

  private mapQuizAuthoringRows(rows: QuizAuthoringRows): QuizAuthoringLocalizedReadModel {
    const { lesson, assessment, questions } = rows;

    return {
      lesson,
      assessment: {
        id: assessment.id,
        passingScorePercentage: assessment.passingScorePercentage,
        attemptLimitMode: assessment.attemptLimitMode,
        maximumAttempts: assessment.maximumAttempts,
        attemptCooldown: assessment.attemptCooldown,
        timeLimitMinutes: assessment.timeLimitMinutes,
        feedbackMode: assessment.feedbackMode,
        questionOrderMode: assessment.questionOrderMode,
        answerOptionOrderMode: assessment.answerOptionOrderMode,
        baseLanguage: assessment.baseLanguage,
        availableLocales: assessment.availableLocales,
      },
      feedbackRanges: rows.feedbackRanges.map((range) => ({
        id: range.id,
        minPercent: range.minPercent,
        maxPercent: range.maxPercent,
        message: range.message,
      })),
      questions: questions.map((question) => {
        const blanks = filterItemsByQuestionId(rows.blanks, question.id);
        const orderedBlanks = orderBlanksByPrompt(question.prompt, blanks);

        return {
          id: question.id,
          questionType: question.questionType,
          displayOrder: question.displayOrder,
          maximumPoints: question.maximumPoints,
          gradingMode: question.gradingMode,
          scoringMode: question.scoringMode,
          prompt: question.prompt,
          title: question.title,
          description: question.description || null,
          correctFeedback: question.correctFeedback || null,
          incorrectFeedback: question.incorrectFeedback || null,
          photoS3Key:
            rows.promptImages.find((image) => image.questionId === question.id)?.reference ?? null,
          options: filterItemsByQuestionId(rows.choiceOptions, question.id).map((option) => ({
            id: option.id,
            displayOrder: option.displayOrder,
            isCorrect: option.isCorrect,
            label: option.label,
            feedback: option.feedback || null,
          })),
          trueFalseStatements: filterItemsByQuestionId(rows.trueFalseStatements, question.id).map(
            (statement) => ({
              id: statement.id,
              displayOrder: statement.displayOrder,
              correctValue: statement.correctValue,
              statement: statement.statement,
              feedback: statement.feedback || null,
            }),
          ),
          scaleOptions: filterItemsByQuestionId(rows.scaleOptions, question.id).map((option) => ({
            id: option.id,
            displayOrder: option.displayOrder,
            scaleValue: option.scaleValue,
            label: option.label,
          })),
          openTextSettings:
            rows.openTextSettings.find((settings) => settings.questionId === question.id) ?? null,
          blanks: orderedBlanks.map((blank) => ({
            id: blank.id,
            textComparisonMode: blank.textComparisonMode,
            answerSets: rows.answerSets
              .filter((answerSet) => answerSet.blankId === blank.id)
              .map((answerSet) => ({
                preferredAnswer: answerSet.preferredAnswer,
                acceptedAnswers: answerSet.acceptedAnswers,
              })),
          })),
          dragAndDropOptions: filterItemsByQuestionId(rows.dragOptions, question.id).map(
            (option) => ({
              id: option.id,
              label: option.label,
              targetBlankId: option.targetBlankId,
              displayOrder: option.displayOrder,
            }),
          ),
          matchingPairs: filterItemsByQuestionId(rows.matchingPairs, question.id).map((pair) => ({
            id: pair.id,
            displayOrder: pair.displayOrder,
            prompt: pair.prompt,
            match: pair.match,
            feedback: pair.feedback || null,
          })),
        };
      }),
    };
  }

  private validateQuizAuthoringInput(
    input: QuizAuthoringInput,
    options: { requireChapterId: boolean; requireQuestions: boolean },
  ) {
    if (options.requireChapterId && !input.chapterId)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
    if (options.requireQuestions && !input.questions?.length)
      throw new BadRequestException("adminCourseView.errors.lesson.questionsRequired");
    if (input.title.length > MAX_LESSON_TITLE_LENGTH)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
    if (input.thresholdScore < 0 || input.thresholdScore > 100)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
    if (input.attemptsLimit !== null && input.attemptsLimit < 1)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
    if (input.quizCooldownInHours !== null && input.quizCooldownInHours <= 0)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
    if (
      typeof input.timeLimitMinutes === "number" &&
      (!Number.isInteger(input.timeLimitMinutes) ||
        input.timeLimitMinutes < ASSESSMENT_TIME_LIMIT_MINUTES.MIN ||
        input.timeLimitMinutes > ASSESSMENT_TIME_LIMIT_MINUTES.MAX)
    )
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
    if (
      input.questions?.some(
        (question) =>
          question.questionType === ASSESSMENT_QUESTION_TYPES.MATCHING &&
          !hasValidMatchingPairs(question.matchingPairs),
      )
    )
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
    this.assertValidFeedbackRanges(input.feedbackRanges);
  }

  private assertValidFeedbackRanges(ranges: QuizAuthoringFeedbackRange[] | undefined) {
    if (!ranges) return;

    const issues = validateFeedbackRanges(ranges);

    if (issues.length)
      throw new BadRequestException({
        message: "courseAuthoring.errors.invalidFeedbackRanges",
        issues,
      });
  }

  private validateTranslatedSave(
    input: QuizAuthoringInput,
    existingQuiz: QuizAuthoringLocalizedReadModel,
  ) {
    if (input.language === existingQuiz.assessment.baseLanguage) return;

    if (input.questions)
      this.validateTranslatedQuizStructure(input.questions, existingQuiz.questions);
    this.validateTranslatedFeedbackRanges(input.feedbackRanges, existingQuiz.feedbackRanges);
    this.validateTranslatedOrderModes(input, existingQuiz.assessment);
  }

  private validateTranslatedOrderModes(
    input: QuizAuthoringInput,
    existingAssessment: QuizAuthoringLocalizedReadModel["assessment"],
  ) {
    const changesQuestionOrderMode =
      input.questionOrderMode !== undefined &&
      input.questionOrderMode !== existingAssessment.questionOrderMode;
    const changesAnswerOptionOrderMode =
      input.answerOptionOrderMode !== undefined &&
      input.answerOptionOrderMode !== existingAssessment.answerOptionOrderMode;

    if (changesQuestionOrderMode || changesAnswerOptionOrderMode)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
  }

  private validateTranslatedQuizStructure(
    translatedQuestions: QuizAuthoringQuestion[],
    existingQuestions: ReturnType<QuizAuthoringService["mapQuizAuthoringRows"]>["questions"],
  ) {
    if (translatedQuestions.length !== existingQuestions.length)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");

    const hasStructureMismatch = translatedQuestions.some(
      (question, index) =>
        question.displayOrder !== existingQuestions[index]?.displayOrder ||
        question.questionType !== existingQuestions[index]?.questionType ||
        question.scoringMode !== existingQuestions[index]?.scoringMode,
    );

    if (hasStructureMismatch)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
  }

  private validateTranslatedFeedbackRanges(
    translatedRanges: QuizAuthoringFeedbackRange[] | undefined,
    existingRanges: QuizAuthoringFeedbackRange[],
  ) {
    if (!translatedRanges) return;

    const existingRangesById = new Map(existingRanges.map((range) => [range.id, range]));
    const matchedIds = new Set(translatedRanges.map(({ id }) => id));
    const hasStructureMismatch =
      translatedRanges.length !== existingRanges.length ||
      matchedIds.size !== existingRanges.length ||
      translatedRanges.some((range) => {
        const existingRange = range.id ? existingRangesById.get(range.id) : undefined;
        return (
          !existingRange ||
          existingRange.minPercent !== range.minPercent ||
          existingRange.maxPercent !== range.maxPercent
        );
      });

    if (hasStructureMismatch)
      throw new BadRequestException("adminCourseView.errors.lesson.quizCreateFailed");
  }

  private toAssessmentData(input: QuizAuthoringInput): QuizLessonCreateData["assessment"] {
    return {
      passingScorePercentage: String(input.thresholdScore),
      attemptLimitMode:
        input.attemptsLimit === null
          ? ASSESSMENT_ATTEMPT_LIMIT_MODES.NONE
          : ASSESSMENT_ATTEMPT_LIMIT_MODES.LIFETIME,
      maximumAttempts: input.attemptsLimit,
      attemptCooldown:
        input.attemptsLimit === null || input.quizCooldownInHours === null
          ? null
          : `${input.quizCooldownInHours} hours`,
      timeLimitMinutes: input.timeLimitMinutes ?? null,
      feedbackMode: input.feedbackMode ?? ASSESSMENT_FEEDBACK_MODES.FULL,
      questionOrderMode: input.questionOrderMode ?? ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
      answerOptionOrderMode: input.answerOptionOrderMode ?? ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
      baseLanguage: input.language,
      availableLocales: [input.language],
    };
  }

  private getAttemptLimitUpdate(input: UpdateQuizLessonBody) {
    if (input.attemptsLimit === undefined) return {};

    const update = {
      attemptLimitMode:
        input.attemptsLimit === null
          ? ASSESSMENT_ATTEMPT_LIMIT_MODES.NONE
          : ASSESSMENT_ATTEMPT_LIMIT_MODES.LIFETIME,
      maximumAttempts: input.attemptsLimit,
    };

    if (input.attemptsLimit === null || input.quizCooldownInHours === null)
      return { ...update, attemptCooldown: null };

    if (input.quizCooldownInHours !== undefined)
      return { ...update, attemptCooldown: `${input.quizCooldownInHours} hours` };

    return update;
  }

  private getLessonAttemptLimitUpdate(input: UpdateQuizLessonBody) {
    if (input.attemptsLimit === undefined) return {};
    if (input.attemptsLimit === null) return { attemptsLimit: null, quizCooldownInHours: null };
    return { attemptsLimit: input.attemptsLimit };
  }
}
