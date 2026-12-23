import type {
  CourseVersionComparison,
  CourseVersionWordingChange,
} from "./comparison/course-version-comparison.types";
import type {
  COURSE_CONTENT_WRITE_BLOCKERS,
  COURSE_VERSION_AUDIENCES,
  QUESTION_PART_TABLES,
} from "./course-version.constants";
import type {
  COURSE_LEARNING_STATE_KINDS,
  CourseLearningStateKind,
  CourseVersionStatus,
  SupportedLanguages,
} from "@repo/shared";
import type { SQLWrapper } from "drizzle-orm";
import type { UUIDType } from "src/common";
import type { ActorUserType } from "src/common/types/actor-user.type";
import type { SourceSnapshot } from "src/course-transfer/types/course-transfer-graph.types";

export type QuestionPartTable = (typeof QUESTION_PART_TABLES)[number];

export type PublishedCourseVersionInsert = {
  courseId: UUIDType;
  major: number;
  minor: number;
  publishedById: UUIDType | null;
};

export type CourseContentWriteTarget =
  | { courseId: UUIDType }
  | { chapterId: UUIDType }
  | { lessonId: UUIDType };

export type CourseContentWriteBlocker =
  (typeof COURSE_CONTENT_WRITE_BLOCKERS)[keyof typeof COURSE_CONTENT_WRITE_BLOCKERS];

export type CourseVersionAudience =
  (typeof COURSE_VERSION_AUDIENCES)[keyof typeof COURSE_VERSION_AUDIENCES];

export type CourseVersionViewer =
  | { audience: typeof COURSE_VERSION_AUDIENCES.LEARNER; studentId: UUIDType | SQLWrapper }
  | { audience: typeof COURSE_VERSION_AUDIENCES.PUBLISHED }
  | { audience: typeof COURSE_VERSION_AUDIENCES.AUTHORING }
  | { audience: typeof COURSE_VERSION_AUDIENCES.EXACT; courseVersionId: UUIDType };

export type CourseVersionSummary = {
  id: UUIDType;
  courseId: UUIDType;
  status: CourseVersionStatus;
  major: number | null;
};

export type DraftVersionPublication = {
  versionId: UUIDType;
  major: number;
  publishedById: UUIDType;
};

export type CourseVersionRevisionInsert = {
  courseVersionId: UUIDType;
  minor: number;
  publishedById: UUIDType;
  changes: CourseVersionWordingChange[];
};

export type CourseVersionRunInsert = {
  courseId: UUIDType;
  courseVersionId: UUIDType;
  studentId: UUIDType;
  kind: Exclude<CourseLearningStateKind, typeof COURSE_LEARNING_STATE_KINDS.CLOSED>;
  previousStateId: UUIDType | null;
};

/** How a learner moves to the newest version: which run it starts from and what it becomes. */
export type CourseVersionSwitchPlan = {
  sourceRunId: UUIDType;
  sourceVersionId: UUIDType;
  sourceMajor: number;
  closesSourceRun: boolean;
  newRunKind: CourseVersionRunInsert["kind"];
  previousStateId: UUIDType | null;
};

export type CourseVersionProgressRecount = {
  courseId: UUIDType;
  studentId: UUIDType;
  courseVersionId: UUIDType;
  actor: ActorUserType;
};

export type LearnersInProgressQuery = {
  courseId: UUIDType;
  newestVersionId: UUIDType;
  studentIds?: UUIDType[];
};

export type SwitchNotificationQuery = {
  studentId: UUIDType;
  courseId: UUIDType;
  language: SupportedLanguages;
};

/** A forced switch names the administrator, so the learner is told who moved them. */
export type CourseVersionRevisionReference = { id: UUIDType; minor: number };

export type CourseVersionPair = { sourceVersionId: UUIDType; newestVersionId: UUIDType };

export type CourseVersionCarryOver = {
  switchPlan: CourseVersionSwitchPlan;
  newestVersionId: UUIDType;
  newRunId: UUIDType;
};

/** A version compared with the newest one, as a version switch reads it. */
export type NewestVersionComparison = {
  comparison: CourseVersionComparison;
  newestSnapshot: SourceSnapshot;
  lessonSequenceEnabled: boolean;
};

/**
 * Comparisons already made in one operation, keyed by source and newest version, so switching many
 * learners compares each pair of versions once.
 */
export type NewestVersionComparisons = Map<string, Promise<NewestVersionComparison>>;

export type CourseVersionSwitchOptions = {
  comparisons?: NewestVersionComparisons;
};

/** The version an administrator approved for a forced switch, and who approved it. */
export type ForcedVersionSwitchTarget = {
  actorId: UUIDType;
  targetVersionId: UUIDType;
};

export type ForcedVersionSwitchRequest = ForcedVersionSwitchTarget & {
  comparisons: NewestVersionComparisons;
};

export type LearnerVersionSwitch = {
  comparisons: NewestVersionComparisons;
  forcedSwitch?: ForcedVersionSwitchTarget;
};

export type SwitchTargetVersion = { id: UUIDType; major: number; minor: number };

export type CompletedRunVersionQuery = {
  courseId: UUIDType;
  studentId: UUIDType;
  completedAt: Date;
};

export type CompletedCourseVersion = {
  courseVersionNumber: string | null;
};

export type CourseLocalesUpdate = {
  courseId: UUIDType;
  availableLocales: SupportedLanguages[];
  removedLanguages: SupportedLanguages[];
};

export type LessonMediaProgress = {
  id: UUIDType;
  createdAt: string;
  updatedAt: string;
  lessonId: UUIDType;
  resourceEntityId: UUIDType;
  learningStateId: UUIDType | null;
};

export type LessonMediaFile = { reference: string; contentType: string };

export type LessonMediaProgressOfResource<Progress extends LessonMediaProgress> =
  LessonMediaFile & {
    progress: Progress;
    resourceId: UUIDType;
  };

export type MediaProgressDestination = {
  newRunId: UUIDType;
  newLessonIdBySourceLessonId: Map<UUIDType, UUIDType>;
  newLessonLinks: (LessonMediaFile & {
    lessonId: UUIDType;
    resourceId: UUIDType;
    resourceEntityId: UUIDType;
  })[];
};
