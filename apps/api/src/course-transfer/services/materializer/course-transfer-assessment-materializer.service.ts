import { randomUUID } from "node:crypto";

import { Injectable } from "@nestjs/common";
import {
  ENTITY_TYPES,
  isSupportedLanguage,
  type LocalizedText,
  MASTER_COURSE_ENTITY_TYPES,
} from "@repo/shared";
import { uniq, uniqBy } from "lodash";

import { COURSE_TRANSFER_RESOURCE_GROUPS } from "src/course-transfer/course-transfer.constants";
import { CourseTransferGraphRepository } from "src/course-transfer/repositories/course-transfer-graph.repository";
import { getCopiedInternalReference } from "src/course-transfer/utils/course-transfer-graph.utils";
import {
  assignUnknownLocalizedBlankMarkers,
  copiedLineage,
  getCopiedBlankIdsInQuizOrder,
  getQuestionBlankMarkerMap,
  isFillInTheBlanksQuestion,
  mapTargetAssessmentValues,
  mirroredLineage,
  omitCopiedRowFields,
  rewriteLocalizedBlankAnswerIds,
  toTargetDetailId,
} from "src/course-transfer/utils/course-transfer-materializer.utils";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { assessmentQuestionChoiceOptions } from "src/storage/schema";
import { toJsonbBuildObject, toNullableJsonbBuildObject } from "src/utils/jsonb";

import { CourseTransferEntityMappingService } from "./course-transfer-entity-mapping.service";

import type { DatabasePg, UUIDType } from "src/common";
import type {
  AssessmentUpsertValues,
  DuplicateOptionsParams,
  DuplicateQuestionsParams,
  QuestionJsonbInsert,
  SourceSnapshot,
  SyncAssessmentFeedbackRangesParams,
  SyncAssessmentQuestionDetailsParams,
  SyncFillInTheBlanksQuestionReferencesParams,
  SyncOptionsParams,
  SyncQuestionsParams,
} from "src/course-transfer/types/course-transfer-graph.types";

/** Copies assessments with their questions, answer options, per-type details and feedback ranges. */
@Injectable()
export class CourseTransferAssessmentMaterializerService {
  constructor(
    private readonly courseTransferGraphRepository: CourseTransferGraphRepository,
    private readonly courseTransferEntityMappingService: CourseTransferEntityMappingService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
  ) {}

  async syncQuestions(params: SyncQuestionsParams, transaction: DatabasePg) {
    const questionMap = new Map<UUIDType, UUIDType>();

    await this.syncAssessmentSettings(params.sourceSnapshot, params.lessonMap);

    for (const sourceQuestion of params.sourceSnapshot.questions) {
      const mappedLessonId = params.lessonMap.get(sourceQuestion.lessonId);
      if (!mappedLessonId) continue;
      const sourceAssessment = params.sourceSnapshot.assessments.find(
        (assessment) => assessment.lessonId === sourceQuestion.lessonId,
      );
      if (!sourceAssessment) continue;

      const questionValues = {
        lessonId: mappedLessonId,
        type: sourceQuestion.type,
        prompt: toJsonbBuildObject(sourceQuestion.prompt),
        description: toNullableJsonbBuildObject(sourceQuestion.description),
        title: toJsonbBuildObject(sourceQuestion.title),
        displayOrder: sourceQuestion.displayOrder,
        gradingMode: sourceQuestion.gradingMode,
        scoringMode: sourceQuestion.scoringMode,
        solutionExplanation: toNullableJsonbBuildObject(sourceQuestion.solutionExplanation),
        correctFeedback: toNullableJsonbBuildObject(sourceQuestion.correctFeedback),
        incorrectFeedback: toNullableJsonbBuildObject(sourceQuestion.incorrectFeedback),
        photoS3Key: getCopiedInternalReference(
          params.resourceCollection,
          COURSE_TRANSFER_RESOURCE_GROUPS.QUESTIONS,
          ENTITY_TYPES.QUESTION,
          sourceQuestion.id,
          "photoS3Key",
          sourceQuestion.photoS3Key,
        ),
        ...mirroredLineage(sourceQuestion.lineageId),
      };

      const mappedId = await this.courseTransferEntityMappingService.resolveOrCreateMappedTargetId(
        params.entityMapScope,
        MASTER_COURSE_ENTITY_TYPES.QUESTION,
        sourceQuestion.id,
        () =>
          this.createTargetQuestion(
            { ...questionValues, authorId: params.targetAuthorId },
            mapTargetAssessmentValues(sourceAssessment, mappedLessonId),
          ),
        transaction,
      );

      await this.courseTransferGraphRepository.updateTargetQuestion(mappedId, questionValues);

      questionMap.set(sourceQuestion.id, mappedId);
    }

    return questionMap;
  }

  async duplicateQuestions(params: DuplicateQuestionsParams) {
    const questionMap = new Map<UUIDType, UUIDType>();

    await this.syncAssessmentSettings(params.sourceSnapshot, params.lessonMap);

    const copiedQuestions = params.sourceSnapshot.questions.flatMap((sourceQuestion) => {
      const mappedLessonId = params.lessonMap.get(sourceQuestion.lessonId);
      if (!mappedLessonId) return [];
      const sourceAssessment = params.sourceSnapshot.assessments.find(
        (assessment) => assessment.lessonId === sourceQuestion.lessonId,
      );
      if (!sourceAssessment) return [];

      const duplicatedQuestionValues = omitCopiedRowFields(sourceQuestion, [
        "id",
        "lineageId",
        "createdAt",
        "updatedAt",
        "lessonId",
        "authorId",
        "tenantId",
      ] as const);

      const targetQuestionId = randomUUID();
      questionMap.set(sourceQuestion.id, targetQuestionId);

      return [
        {
          id: targetQuestionId,
          assessmentValues: mapTargetAssessmentValues(sourceAssessment, mappedLessonId),
          values: {
            ...duplicatedQuestionValues,
            ...copiedLineage(params.mode, sourceQuestion.lineageId),
            lessonId: mappedLessonId,
            prompt: toJsonbBuildObject(sourceQuestion.prompt),
            description: toNullableJsonbBuildObject(sourceQuestion.description),
            title: toJsonbBuildObject(sourceQuestion.title),
            solutionExplanation: toNullableJsonbBuildObject(sourceQuestion.solutionExplanation),
            correctFeedback: toNullableJsonbBuildObject(sourceQuestion.correctFeedback),
            incorrectFeedback: toNullableJsonbBuildObject(sourceQuestion.incorrectFeedback),
            photoS3Key: getCopiedInternalReference(
              params.resourceCollection,
              COURSE_TRANSFER_RESOURCE_GROUPS.QUESTIONS,
              ENTITY_TYPES.QUESTION,
              sourceQuestion.id,
              "photoS3Key",
              sourceQuestion.photoS3Key,
            ),
            authorId: params.targetAuthorId,
          },
        },
      ];
    });

    await this.createTargetQuestions(copiedQuestions);

    return questionMap;
  }

  async syncOptions(
    { entityMapScope, sourceSnapshot, questionMap }: SyncOptionsParams,
    transaction: DatabasePg,
  ) {
    await this.courseTransferEntityMappingService.cleanupMissingMappings(
      entityMapScope,
      MASTER_COURSE_ENTITY_TYPES.OPTION,
      sourceSnapshot.options.map(({ id }) => id),
      assessmentQuestionChoiceOptions,
      transaction,
    );

    const mappings = await this.courseTransferGraphRepository.getMappings(
      entityMapScope,
      MASTER_COURSE_ENTITY_TYPES.OPTION,
      transaction,
    );

    const existingOptionMap = new Map(
      mappings.map(({ sourceEntityId, targetEntityId }) => [sourceEntityId, targetEntityId]),
    );

    const optionMap = await this.tenantDbRunnerService.transaction(async () => {
      await this.releaseTargetOptionDisplayOrders([...questionMap.values()]);

      const syncedOptions = new Map<UUIDType, UUIDType>();
      for (const sourceOption of sourceSnapshot.options) {
        const targetQuestionId = questionMap.get(sourceOption.questionId);
        if (!targetQuestionId) continue;

        const targetOptionId = await this.syncTargetOption(
          sourceOption,
          targetQuestionId,
          existingOptionMap.get(sourceOption.id),
        );
        syncedOptions.set(sourceOption.id, targetOptionId);
      }
      return syncedOptions;
    });

    for (const [sourceId, targetId] of optionMap) {
      await this.courseTransferGraphRepository.upsertMap(
        entityMapScope,
        MASTER_COURSE_ENTITY_TYPES.OPTION,
        sourceId,
        targetId,
        transaction,
      );
    }
    return optionMap;
  }

  async duplicateOptions(params: DuplicateOptionsParams) {
    const optionMap = new Map<UUIDType, UUIDType>();

    const targetOptions = params.sourceSnapshot.options.flatMap((sourceOption) => {
      const mappedQuestionId = params.questionMap.get(sourceOption.questionId);
      if (!mappedQuestionId) return [];

      const [optionTextEntry] = Object.entries(sourceOption.optionText ?? {});
      if (!optionTextEntry) return [];

      const [language, label] = optionTextEntry;
      if (!isSupportedLanguage(language) || label === undefined) return [];

      const targetOptionId = randomUUID();
      optionMap.set(sourceOption.id, targetOptionId);

      return [
        {
          id: targetOptionId,
          questionId: mappedQuestionId,
          language,
          label,
          isCorrect: sourceOption.isCorrect,
          displayOrder: sourceOption.displayOrder,
          feedback: sourceOption.feedback,
        },
      ];
    });

    await this.courseTransferGraphRepository.createTargetOptions(targetOptions);

    return optionMap;
  }

  /**
   * Upserts per-type question details (matching pairs, scales, open text, true/false, blanks,
   * drag-and-drop) under ids derived from the target course, and returns source→target blank ids.
   */
  async syncAssessmentQuestionDetails(params: SyncAssessmentQuestionDetailsParams) {
    const blankMap = new Map<UUIDType, UUIDType>();
    const targetDetailIdOf = (sourceDetailId: UUIDType) =>
      toTargetDetailId(sourceDetailId, params.targetCourseId);
    const targetQuestionIds = [...params.questionMap.values()];

    await this.courseTransferGraphRepository.deleteStaleTargetQuestionDetails({
      questionIds: targetQuestionIds,
      scaleOptionIds: params.sourceSnapshot.assessmentQuestionScaleOptions.map(({ id }) =>
        targetDetailIdOf(id),
      ),
      trueFalseStatementIds: params.sourceSnapshot.assessmentQuestionTrueFalseStatements.map(
        ({ id }) => targetDetailIdOf(id),
      ),
      blankIds: params.sourceSnapshot.assessmentQuestionBlanks.map(({ id }) =>
        targetDetailIdOf(id),
      ),
      dragAndDropOptionIds: params.sourceSnapshot.assessmentQuestionDragAndDropOptions.map(
        ({ id }) => targetDetailIdOf(id),
      ),
      matchingPairIds: params.sourceSnapshot.assessmentQuestionMatchingPairs.map(({ id }) =>
        targetDetailIdOf(id),
      ),
    });
    await this.courseTransferGraphRepository.parkTargetMatchingPairs(targetQuestionIds);

    for (const sourcePair of params.sourceSnapshot.assessmentQuestionMatchingPairs) {
      const targetQuestionId = params.questionMap.get(sourcePair.questionId);

      if (!targetQuestionId) continue;

      await this.courseTransferGraphRepository.upsertTargetMatchingPair({
        id: targetDetailIdOf(sourcePair.id),
        questionId: targetQuestionId,
        language: sourcePair.language,
        displayOrder: sourcePair.displayOrder,
        prompt: sourcePair.prompt,
        match: sourcePair.match,
        feedback: sourcePair.feedback,
      });
    }

    for (const sourceOption of params.sourceSnapshot.assessmentQuestionScaleOptions) {
      const targetQuestionId = params.questionMap.get(sourceOption.questionId);

      if (!targetQuestionId) continue;

      await this.courseTransferGraphRepository.upsertTargetScaleOption({
        id: targetDetailIdOf(sourceOption.id),
        questionId: targetQuestionId,
        scaleValue: sourceOption.scaleValue,
        displayOrder: sourceOption.displayOrder,
        label: sourceOption.label as LocalizedText,
      });
    }

    for (const sourceSettings of params.sourceSnapshot.assessmentQuestionOpenTextSettings) {
      const targetQuestionId = params.questionMap.get(sourceSettings.questionId);

      if (!targetQuestionId) continue;

      await this.courseTransferGraphRepository.upsertTargetOpenTextSettings({
        questionId: targetQuestionId,
        minimumCharacters: sourceSettings.minimumCharacters,
        maximumCharacters: sourceSettings.maximumCharacters,
        reviewerInstructions: sourceSettings.reviewerInstructions,
      });
    }

    for (const sourceStatement of params.sourceSnapshot.assessmentQuestionTrueFalseStatements) {
      const targetQuestionId = params.questionMap.get(sourceStatement.questionId);

      if (!targetQuestionId) continue;

      await this.courseTransferGraphRepository.upsertTargetTrueFalseStatement({
        id: targetDetailIdOf(sourceStatement.id),
        questionId: targetQuestionId,
        language: sourceStatement.language,
        displayOrder: sourceStatement.displayOrder,
        correctValue: sourceStatement.correctValue,
        statement: sourceStatement.statement,
        feedback: sourceStatement.feedback,
      });
    }

    for (const sourceBlank of params.sourceSnapshot.assessmentQuestionBlanks) {
      const targetQuestionId = params.questionMap.get(sourceBlank.questionId);

      if (!targetQuestionId) continue;

      const targetBlankId = targetDetailIdOf(sourceBlank.id);

      await this.courseTransferGraphRepository.upsertTargetBlank({
        id: targetBlankId,
        questionId: targetQuestionId,
        textComparisonMode: sourceBlank.textComparisonMode,
      });

      blankMap.set(sourceBlank.id, targetBlankId);
    }

    for (const sourceAnswerSet of params.sourceSnapshot.assessmentQuestionBlankAnswerSets) {
      const targetBlankId = blankMap.get(sourceAnswerSet.blankId);

      if (!targetBlankId) continue;

      await this.courseTransferGraphRepository.upsertTargetBlankAnswerSet({
        blankId: targetBlankId,
        language: sourceAnswerSet.language,
        preferredAnswer: sourceAnswerSet.preferredAnswer,
        acceptedAnswers: sourceAnswerSet.acceptedAnswers,
      });
    }

    for (const sourceOption of params.sourceSnapshot.assessmentQuestionDragAndDropOptions) {
      const targetQuestionId = params.questionMap.get(sourceOption.questionId);

      if (!targetQuestionId) continue;

      const targetBlankId = sourceOption.targetBlankId
        ? (blankMap.get(sourceOption.targetBlankId) ?? null)
        : null;

      if (targetBlankId) blankMap.set(sourceOption.id, targetBlankId);

      await this.courseTransferGraphRepository.upsertTargetDragAndDropOption({
        id: targetDetailIdOf(sourceOption.id),
        questionId: targetQuestionId,
        language: sourceOption.language,
        label: sourceOption.label,
        targetBlankId,
        displayOrder: sourceOption.displayOrder,
      });
    }

    return blankMap;
  }

  async syncAssessmentFeedbackRanges(params: SyncAssessmentFeedbackRangesParams) {
    const targetLessonIds = params.sourceSnapshot.assessments
      .map((assessment) => params.lessonMap.get(assessment.lessonId))
      .filter((lessonId): lessonId is UUIDType => Boolean(lessonId));
    const targetAssessmentRows =
      await this.courseTransferGraphRepository.findAssessmentIdsByLessonIds(targetLessonIds);
    const targetAssessmentIdByLessonId = new Map(
      targetAssessmentRows.map((row) => [row.lessonId, row.id]),
    );

    const rangesBySourceAssessmentId = new Map<
      UUIDType,
      SourceSnapshot["assessmentFeedbackRanges"]
    >();
    for (const range of params.sourceSnapshot.assessmentFeedbackRanges) {
      const group = rangesBySourceAssessmentId.get(range.assessmentId) ?? [];
      group.push(range);
      rangesBySourceAssessmentId.set(range.assessmentId, group);
    }

    const targetAssessmentIds: UUIDType[] = [];
    const plannedRanges: Array<{
      targetAssessmentId: UUIDType;
      targetRangeId: UUIDType;
      source: SourceSnapshot["assessmentFeedbackRanges"][number];
    }> = [];

    for (const sourceAssessment of params.sourceSnapshot.assessments) {
      const targetLessonId = params.lessonMap.get(sourceAssessment.lessonId);
      if (!targetLessonId) continue;

      const targetAssessmentId = targetAssessmentIdByLessonId.get(targetLessonId);
      if (!targetAssessmentId) continue;

      targetAssessmentIds.push(targetAssessmentId);

      for (const source of rangesBySourceAssessmentId.get(sourceAssessment.id) ?? []) {
        plannedRanges.push({
          targetAssessmentId,
          targetRangeId: toTargetDetailId(source.id, params.targetCourseId),
          source,
        });
      }
    }

    await this.courseTransferGraphRepository.deleteStaleTargetFeedbackRanges(
      targetAssessmentIds,
      plannedRanges.map(({ targetRangeId }) => targetRangeId),
    );
    await this.courseTransferGraphRepository.parkTargetFeedbackRanges(targetAssessmentIds);

    for (const { targetAssessmentId, targetRangeId, source } of plannedRanges) {
      await this.courseTransferGraphRepository.upsertTargetFeedbackRange({
        id: targetRangeId,
        assessmentId: targetAssessmentId,
        minPercent: source.minPercent,
        maxPercent: source.maxPercent,
        displayOrder: source.displayOrder,
        message: source.message as LocalizedText,
      });
    }
  }

  /** Points blank markers in fill-in-the-blanks question text at the copied options and blanks. */
  async syncFillInTheBlanksQuestionReferences(params: SyncFillInTheBlanksQuestionReferencesParams) {
    if (!params.optionMap.size && !params.blankMap.size) return;

    for (const sourceQuestion of params.sourceSnapshot.questions) {
      if (!isFillInTheBlanksQuestion(sourceQuestion)) continue;

      const mappedQuestionId = params.questionMap.get(sourceQuestion.id);
      if (!mappedQuestionId) continue;

      const blankMap = getQuestionBlankMarkerMap(sourceQuestion, params);
      const description = rewriteLocalizedBlankAnswerIds(sourceQuestion.description, {
        ...params,
        blankMap,
      });
      const rewrittenPrompt = rewriteLocalizedBlankAnswerIds(sourceQuestion.prompt, {
        ...params,
        blankMap,
      });
      const prompt = params.repairsUnknownMarkers
        ? assignUnknownLocalizedBlankMarkers(
            rewrittenPrompt,
            getCopiedBlankIdsInQuizOrder(sourceQuestion, params),
          )
        : rewrittenPrompt;

      await this.courseTransferGraphRepository.updateTargetQuestion(mappedQuestionId, {
        prompt: toJsonbBuildObject(prompt),
        description: toNullableJsonbBuildObject(description),
      });
    }
  }

  private async syncAssessmentSettings(
    sourceSnapshot: SourceSnapshot,
    lessonMap: Map<UUIDType, UUIDType>,
  ) {
    for (const sourceAssessment of sourceSnapshot.assessments) {
      const targetLessonId = lessonMap.get(sourceAssessment.lessonId);

      if (!targetLessonId) continue;

      await this.courseTransferGraphRepository.upsertTargetAssessment(
        mapTargetAssessmentValues(sourceAssessment, targetLessonId),
      );
    }
  }

  private async createTargetQuestion(
    values: QuestionJsonbInsert,
    assessmentValues: AssessmentUpsertValues,
  ): Promise<UUIDType> {
    await this.courseTransferGraphRepository.insertTargetAssessmentIfMissing(assessmentValues);
    const assessmentId = await this.courseTransferGraphRepository.findAssessmentIdByLessonId(
      values.lessonId,
    );
    if (!assessmentId) throw new Error("Target assessment was not created");

    return this.courseTransferGraphRepository.createTargetQuestion(assessmentId, values);
  }

  /** Makes sure each question's lesson has its assessment, then inserts the questions under it. */
  private async createTargetQuestions(
    copiedQuestions: {
      id: UUIDType;
      assessmentValues: AssessmentUpsertValues;
      values: QuestionJsonbInsert;
    }[],
  ) {
    if (!copiedQuestions.length) return;

    await this.courseTransferGraphRepository.insertTargetAssessmentsIfMissing(
      uniqBy(
        copiedQuestions.map(({ assessmentValues }) => assessmentValues),
        "lessonId",
      ),
    );
    const assessmentRows = await this.courseTransferGraphRepository.findAssessmentIdsByLessonIds(
      uniq(copiedQuestions.map(({ values }) => values.lessonId)),
    );
    const assessmentIdByLessonId = new Map(
      assessmentRows.map(({ lessonId, id }) => [lessonId, id]),
    );

    await this.courseTransferGraphRepository.createTargetQuestions(
      copiedQuestions.map(({ id, values }) => {
        const assessmentId = assessmentIdByLessonId.get(values.lessonId);
        if (!assessmentId) throw new Error("Target assessment was not created");

        return { id, assessmentId, values };
      }),
    );
  }

  /** Moves existing options to unused negative orders so reordered options cannot collide. */
  private async releaseTargetOptionDisplayOrders(questionIds: UUIDType[]) {
    const options = await this.courseTransferGraphRepository.findOptionDisplayOrders(questionIds);
    let temporaryOrder = Math.min(0, ...options.map(({ displayOrder }) => displayOrder));

    for (const option of options) {
      temporaryOrder -= 1;
      await this.courseTransferGraphRepository.updateOptionDisplayOrder(option.id, temporaryOrder);
    }
  }

  private async syncTargetOption(
    sourceOption: SourceSnapshot["options"][number],
    targetQuestionId: UUIDType,
    targetOptionId?: UUIDType,
  ): Promise<UUIDType> {
    const values = {
      questionId: targetQuestionId,
      optionText: toJsonbBuildObject(sourceOption.optionText),
      isCorrect: sourceOption.isCorrect,
      displayOrder: sourceOption.displayOrder,
      matchedWord: toNullableJsonbBuildObject(sourceOption.matchedWord),
      scaleAnswer: sourceOption.scaleAnswer,
      feedback: sourceOption.feedback,
    };

    if (!targetOptionId) return this.courseTransferGraphRepository.createTargetOption(values);

    await this.courseTransferGraphRepository.updateTargetOption(targetOptionId, values);
    return targetOptionId;
  }
}
