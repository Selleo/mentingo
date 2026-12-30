import { createHash } from "crypto";

import { ENTITY_TYPES, SCORM_PACKAGE_ENTITY_TYPE } from "@repo/shared";
import { match } from "ts-pattern";
import { v5 as uuidv5 } from "uuid";

import {
  COURSE_TRANSFER_MODES,
  COURSE_TRANSFER_RESOURCE_GROUPS,
} from "src/course-transfer/course-transfer.constants";
import {
  getCopiedInternalReference,
  shouldSyncLesson,
} from "src/course-transfer/utils/course-transfer-graph.utils";
import {
  rewriteBlankAnswerIds,
  BLANK_ANSWER_MARKER_REGEX,
} from "src/questions/fill-in-the-blanks.utils";
import { QUESTION_TYPE } from "src/questions/schema/question.types";
import { normalizeBlankPromptMarkers } from "src/quiz/mappers/quiz-authoring-mapper.utils";
import {
  buildTenantResourceUrl,
  mapLocalizedTextEntries,
  replaceResourceReferencesInRichText,
} from "src/resource-library/resource-library.utils";

import type { UUIDType } from "src/common";
import type { CourseTransferContentCopyMode } from "src/course-transfer/course-transfer.types";
import type {
  AssessmentUpsertValues,
  CourseTransferExternalResourceReference,
  CourseTransferResourceCollection,
  GetTargetResourceEntityIdParams,
  GetTargetScormPackageEntityIdParams,
  ResourceEntityInsert,
  SourceSnapshot,
  SyncFillInTheBlanksQuestionReferencesParams,
} from "src/course-transfer/types/course-transfer-graph.types";
import type { CoursesSettings } from "src/courses/types/settings";

export const omitCopiedRowFields = <T extends object, K extends keyof T>(
  source: T,
  keys: readonly K[],
): Omit<T, K> => {
  const copied = { ...source };

  for (const key of keys) {
    delete (copied as Partial<T>)[key];
  }

  return copied as Omit<T, K>;
};

export const countSyncedLessonsInChapter = (
  sourceSnapshot: SourceSnapshot,
  sourceChapterId: UUIDType,
) =>
  sourceSnapshot.lessons.filter(
    (sourceLesson) => sourceLesson.chapterId === sourceChapterId && shouldSyncLesson(sourceLesson),
  ).length;

export const mapTargetAssessmentValues = (
  sourceAssessment: SourceSnapshot["assessments"][number],
  targetLessonId: UUIDType,
): AssessmentUpsertValues => ({
  lessonId: targetLessonId,
  passingScorePercentage: sourceAssessment.passingScorePercentage,
  attemptLimitMode: sourceAssessment.attemptLimitMode,
  maximumAttempts: sourceAssessment.maximumAttempts,
  attemptCooldown: sourceAssessment.attemptCooldown,
  timeLimitMinutes: sourceAssessment.timeLimitMinutes,
  feedbackMode: sourceAssessment.feedbackMode,
  questionOrderMode: sourceAssessment.questionOrderMode,
  answerOptionOrderMode: sourceAssessment.answerOptionOrderMode,
  baseLanguage: sourceAssessment.baseLanguage,
  availableLocales: sourceAssessment.availableLocales,
});

export const buildTargetDocumentChecksum = (
  sourceChecksum: string,
  sourceDocumentId: UUIDType,
  targetTenantId: UUIDType,
) =>
  createHash("sha256")
    .update(`master-course:${targetTenantId}:${sourceDocumentId}:${sourceChecksum}`)
    .digest("hex");

export const getTargetScormPackageEntityId = (
  sourcePackage: SourceSnapshot["scormPackages"][number],
  params: GetTargetScormPackageEntityIdParams,
): UUIDType | undefined =>
  match(sourcePackage.entityType)
    .with(SCORM_PACKAGE_ENTITY_TYPE.COURSE, () => params.targetCourseId)
    .with(SCORM_PACKAGE_ENTITY_TYPE.LESSON, () => params.lessonMap.get(sourcePackage.entityId))
    .otherwise(() => undefined);

export const getTargetResourceEntityId = (
  resourceReference: CourseTransferExternalResourceReference,
  params: GetTargetResourceEntityIdParams,
): UUIDType | undefined =>
  match(resourceReference.source.entityType)
    .with(ENTITY_TYPES.COURSE, () => params.targetCourseId)
    .with(ENTITY_TYPES.LESSON, () => params.lessonMap.get(resourceReference.source.entityId))
    .with(ENTITY_TYPES.ASSESSMENT_QUESTION, () =>
      params.questionMap.get(resourceReference.source.entityId),
    )
    .otherwise(() => undefined);

export const getLessonResourceIdMap = (
  sourceLessonId: UUIDType,
  resourceCollection: CourseTransferResourceCollection,
) => {
  const resourceIdMap = new Map<string, string>();

  for (const resourceReference of Object.values(
    resourceCollection[COURSE_TRANSFER_RESOURCE_GROUPS.LESSONS].external,
  )) {
    if (resourceReference.source.entityId !== sourceLessonId) continue;
    if (!resourceReference.target.resourceId) continue;

    resourceIdMap.set(resourceReference.source.resourceId, resourceReference.target.resourceId);
  }

  return resourceIdMap;
};

export const rewriteLocalizedRichTextResourceIds = (
  value: unknown,
  resourceIdMap: Map<string, string>,
  targetTenantHost: string,
) =>
  mapLocalizedTextEntries(value, (content) =>
    replaceResourceReferencesInRichText(content, resourceIdMap, {
      buildResourceUrl: (resourceId, route) =>
        buildTenantResourceUrl(targetTenantHost, resourceId, route),
    }),
  );

export const isFillInTheBlanksQuestion = (sourceQuestion: SourceSnapshot["questions"][number]) =>
  sourceQuestion.type === QUESTION_TYPE.FILL_IN_THE_BLANKS_TEXT ||
  sourceQuestion.type === QUESTION_TYPE.FILL_IN_THE_BLANKS_DND;

export const rewriteLocalizedBlankAnswerIds = (
  value: unknown,
  params: Pick<SyncFillInTheBlanksQuestionReferencesParams, "optionMap" | "blankMap">,
) => {
  const idMap = new Map(params.optionMap);

  for (const [sourceBlankId, targetBlankId] of params.blankMap) {
    idMap.set(sourceBlankId, targetBlankId);
  }

  return mapLocalizedTextEntries(value, (content) => rewriteBlankAnswerIds(content, idMap));
};

const compareCodePoints = (left: string, right: string) => {
  if (left === right) return 0;
  return left < right ? -1 : 1;
};

/** The copied blanks of a question in the order the quiz reads blanks: creation time, then ID. */
export const getCopiedBlankIdsInQuizOrder = (
  sourceQuestion: SourceSnapshot["questions"][number],
  params: Pick<SyncFillInTheBlanksQuestionReferencesParams, "blankMap" | "sourceSnapshot">,
) =>
  params.sourceSnapshot.assessmentQuestionBlanks
    .filter((blank) => blank.questionId === sourceQuestion.id)
    .sort(
      (left, right) =>
        compareCodePoints(left.createdAt, right.createdAt) || compareCodePoints(left.id, right.id),
    )
    .flatMap((blank) => {
      const copiedBlankId = params.blankMap.get(blank.id);
      return copiedBlankId ? [copiedBlankId] : [];
    });

/**
 * Points prompt markers that name none of the copied blanks at the blanks the quiz shows learners
 * for them, so a copy never stores markers of another course.
 */
export const assignUnknownLocalizedBlankMarkers = (value: unknown, copiedBlankIds: string[]) =>
  mapLocalizedTextEntries(value, (content) => normalizeBlankPromptMarkers(content, copiedBlankIds));

export const getQuestionBlankMarkerMap = (
  sourceQuestion: SourceSnapshot["questions"][number],
  params: Pick<
    SyncFillInTheBlanksQuestionReferencesParams,
    "blankMap" | "sourceSnapshot" | "repairsUnknownMarkers"
  >,
) => {
  const questionBlanks = params.sourceSnapshot.assessmentQuestionBlanks.filter(
    (blank) => blank.questionId === sourceQuestion.id,
  );

  const markerIds = [
    ...new Set(
      Object.values(sourceQuestion.description ?? {}).flatMap((content) =>
        [...content.matchAll(BLANK_ANSWER_MARKER_REGEX)].map(([, markerId]) => markerId),
      ),
    ),
  ];

  const markerMap = new Map(params.blankMap);

  markerIds.forEach((markerId, index) => {
    const sourceBlank =
      questionBlanks.find((blank) => blank.id === markerId) ??
      (params.repairsUnknownMarkers ? questionBlanks[index] : undefined);
    const targetBlankId = sourceBlank ? params.blankMap.get(sourceBlank.id) : undefined;

    if (targetBlankId) markerMap.set(markerId, targetBlankId);
  });

  return markerMap;
};

export const applyCopiedCourseSettingsReferences = (
  courseSettings: CoursesSettings,
  sourceCourseId: UUIDType,
  resourceCollection: CourseTransferResourceCollection,
): CoursesSettings => ({
  ...courseSettings,
  certificateSignature: getCopiedInternalReference(
    resourceCollection,
    COURSE_TRANSFER_RESOURCE_GROUPS.COURSES,
    ENTITY_TYPES.COURSE,
    sourceCourseId,
    "settings.certificateSignature",
    courseSettings.certificateSignature,
  ),
});

/** Keeps the first reference per source resource, since one resource can be linked from many entities. */
export const groupReferencesBySourceResourceId = (
  externalReferences: CourseTransferExternalResourceReference[],
) => {
  const resourceBySourceId = new Map<UUIDType, CourseTransferExternalResourceReference>();

  for (const resourceReference of externalReferences) {
    if (!resourceBySourceId.has(resourceReference.source.resourceId)) {
      resourceBySourceId.set(resourceReference.source.resourceId, resourceReference);
    }
  }

  return resourceBySourceId;
};

/** What a resource link joins; two links with the same key are the same link. */
export const getResourceRelationKey = ({
  resourceId,
  entityType,
  entityId,
  relationshipType,
}: ResourceEntityInsert) => [resourceId, entityType, entityId, relationshipType].join(":");

/** A draft keeps the lineage of the version it copies; any other copy starts new lineages. */
export const copiedLineage = (
  mode: CourseTransferContentCopyMode,
  sourceLineageId: UUIDType,
): { lineageId?: UUIDType } =>
  match(mode)
    .with(COURSE_TRANSFER_MODES.DUPLICATE, () => ({}))
    .with(COURSE_TRANSFER_MODES.VERSION_DRAFT, () => ({ lineageId: sourceLineageId }))
    .exhaustive();

/** Live training lessons belong to their course's scheduled sessions; only a draft takes them. */
export const shouldCopyLesson = (
  mode: CourseTransferContentCopyMode,
  sourceLesson: SourceSnapshot["lessons"][number],
) =>
  match(mode)
    .with(COURSE_TRANSFER_MODES.DUPLICATE, () => shouldSyncLesson(sourceLesson))
    .with(COURSE_TRANSFER_MODES.VERSION_DRAFT, () => true)
    .exhaustive();

/**
 * A mirrored chapter, lesson or question shares its source's lineage, so the receiving course's versions
 * line up the same way the source's do. Archives made before versioning carry no lineage.
 */
export const mirroredLineage = (sourceLineageId: UUIDType | undefined): { lineageId?: UUIDType } =>
  sourceLineageId ? { lineageId: sourceLineageId } : {};

/** Question details and feedback ranges are copied under IDs derived from the target course. */
export const toTargetDetailId = (sourceDetailId: UUIDType, targetCourseId: UUIDType) =>
  uuidv5(sourceDetailId, targetCourseId) as UUIDType;

/** Source to copy IDs of the question details and feedback ranges a copy creates. */
export const getCopiedDetailIds = (sourceSnapshot: SourceSnapshot, targetCourseId: UUIDType) =>
  new Map(
    [
      ...sourceSnapshot.assessmentQuestionMatchingPairs,
      ...sourceSnapshot.assessmentQuestionScaleOptions,
      ...sourceSnapshot.assessmentQuestionTrueFalseStatements,
      ...sourceSnapshot.assessmentQuestionBlanks,
      ...sourceSnapshot.assessmentQuestionDragAndDropOptions,
      ...sourceSnapshot.assessmentFeedbackRanges,
    ].map(({ id }) => [id, toTargetDetailId(id, targetCourseId)]),
  );
