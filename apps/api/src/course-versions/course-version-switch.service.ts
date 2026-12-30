import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { COURSE_LEARNING_STATE_CLOSE_REASONS, COURSE_LEARNING_STATE_KINDS } from "@repo/shared";
import { match, P } from "ts-pattern";

import { CACHE_MANAGER_TOKEN, type Cache } from "src/cache/cache.types";
import { CourseRepetitionService } from "src/course-repetition/course-repetition.service";
import { CourseTransferSnapshotService } from "src/course-transfer/services/course-transfer-snapshot.service";
import { CourseVersionSwitchedEvent } from "src/events";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { CourseCompletionService } from "src/studentLessonProgress/services/course-completion.service";
import { COURSE_PROGRESS_RECOUNT_REASONS } from "src/studentLessonProgress/studentLessonProgress.type";

import { compareCourseVersions } from "./comparison/course-version-comparison";
import { CourseVersionRunRepository } from "./course-version-run.repository";
import { isRedoRequiredOnSwitch, moveMediaProgressToRun } from "./course-version-switch.utils";
import {
  INITIAL_COURSE_VERSION_NUMBER,
  LESSONS_TO_REDO_CACHE_TTL_MS,
} from "./course-version.constants";
import { CourseVersionRepository } from "./course-version.repository";
import { exactCourseVersionViewer } from "./course-version.sql";

import type {
  CourseVersionCarryOver,
  CourseVersionPair,
  CourseVersionProgressRecount,
  CourseVersionRevisionReference,
  CourseVersionSwitchOptions,
  CourseVersionSwitchPlan,
  ForcedVersionSwitchRequest,
  LearnerVersionSwitch,
  LessonMediaProgress,
  LessonMediaProgressOfResource,
  NewestVersionComparison,
  NewestVersionComparisons,
  SwitchTargetVersion,
} from "./course-version.types";
import type { LearnerCourseVersionStatus } from "./schemas/course-version.schema";
import type { DatabasePg, UUIDType } from "src/common";
import type { ActorUserType } from "src/common/types/actor-user.type";

type OpenRun = Awaited<ReturnType<CourseVersionRunRepository["findOpenRuns"]>>[number];

/**
 * Moves a learner forward to a course's newest version. Their run is kept as history; lessons that
 * are identical in both versions keep their completion. Learners never move to an older version.
 */
@Injectable()
export class CourseVersionSwitchService {
  constructor(
    private readonly courseVersionRunRepository: CourseVersionRunRepository,
    private readonly courseVersionRepository: CourseVersionRepository,
    private readonly courseTransferSnapshotService: CourseTransferSnapshotService,
    private readonly courseCompletionService: CourseCompletionService,
    private readonly courseRepetitionService: CourseRepetitionService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly outboxPublisher: OutboxPublisher,
    @Inject(CACHE_MANAGER_TOKEN) private readonly cache: Cache,
  ) {}

  async getLearnerVersionStatus(
    courseId: UUIDType,
    studentId: UUIDType,
    comparisons?: NewestVersionComparisons,
  ): Promise<LearnerCourseVersionStatus> {
    const newestVersion = await this.findNewestVersion(courseId);
    const openRuns = await this.courseVersionRunRepository.findOpenRuns(courseId, studentId);
    const activeRun = this.findActiveRun(openRuns);
    const newerVersionAvailable = Boolean(
      activeRun && activeRun.courseVersionId !== newestVersion.id,
    );
    const lessonsToRedoCount =
      activeRun && newerVersionAvailable
        ? await this.countLessonsToRedo(
            courseId,
            { id: activeRun.courseVersionId, minor: activeRun.minor ?? 0 },
            newestVersion,
            comparisons,
          )
        : 0;

    return {
      courseId,
      newestVersion,
      learnerVersion: activeRun
        ? {
            id: activeRun.courseVersionId,
            major: activeRun.major ?? 1,
            minor: activeRun.minor ?? 0,
          }
        : null,
      completedLearnerVersion: Boolean(
        activeRun?.kind === COURSE_LEARNING_STATE_KINDS.CURRENT && activeRun.completedAt,
      ),
      newerVersionAvailable,
      lessonsToRedoCount,
    };
  }

  /**
   * Starts the learner on the newest version. A run in progress is closed and replaced; a learner
   * who completed their version starts the newest one as a repetition and keeps their completion.
   */
  async switchToNewestVersion(
    courseId: UUIDType,
    studentId: UUIDType,
    actor: ActorUserType,
    { comparisons = new Map() }: CourseVersionSwitchOptions = {},
  ) {
    await this.switchLearnerVersion(courseId, studentId, actor, { comparisons });

    return this.getLearnerVersionStatus(courseId, studentId, comparisons);
  }

  /**
   * Moves a learner still in progress to the version the administrator approved, even when a newer
   * one was published since. Learners who completed their version, including those who completed
   * it while the switch was queued, and learners already on that version or a newer one are left
   * as they are.
   */
  async forceSwitchToVersion(
    courseId: UUIDType,
    studentId: UUIDType,
    actor: ActorUserType,
    { actorId, targetVersionId, comparisons }: ForcedVersionSwitchRequest,
  ) {
    await this.switchLearnerVersion(courseId, studentId, actor, {
      comparisons,
      forcedSwitch: { actorId, targetVersionId },
    });
  }

  private async switchLearnerVersion(
    courseId: UUIDType,
    studentId: UUIDType,
    actor: ActorUserType,
    { comparisons, forcedSwitch }: LearnerVersionSwitch,
  ) {
    if (!(await this.courseVersionRunRepository.hasActiveEnrollment(courseId, studentId))) {
      throw new ForbiddenException("courseVersion.errors.notEnrolled");
    }

    await this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
      await this.courseRepetitionService.lock(courseId, studentId, transaction);

      const targetVersion = forcedSwitch
        ? await this.findForcedTargetVersion(courseId, forcedSwitch.targetVersionId)
        : await this.findNewestVersion(courseId);
      const openRuns = await this.courseVersionRunRepository.findOpenRuns(courseId, studentId);
      const switchPlan = this.planSwitch(openRuns);

      if (switchPlan.sourceVersionId === targetVersion.id) {
        throw new ConflictException("courseVersion.errors.alreadyOnNewestVersion");
      }
      if (forcedSwitch) this.assertForcedSwitchApplies(switchPlan, targetVersion);

      const currentRun = openRuns.find(({ kind }) => kind === COURSE_LEARNING_STATE_KINDS.CURRENT);
      if (currentRun) {
        await this.courseRepetitionService.bindLegacyProgress(
          courseId,
          studentId,
          currentRun.id,
          transaction,
        );
      }
      if (switchPlan.closesSourceRun) {
        await this.courseVersionRunRepository.closeRun(
          switchPlan.sourceRunId,
          COURSE_LEARNING_STATE_CLOSE_REASONS.SWITCHED_VERSION,
        );
      }

      const newRun = await this.courseVersionRunRepository.insertRun({
        courseId,
        courseVersionId: targetVersion.id,
        studentId,
        kind: switchPlan.newRunKind,
        previousStateId: switchPlan.previousStateId,
      });

      await this.carryOverIdenticalLessons(
        courseId,
        { switchPlan, newestVersionId: targetVersion.id, newRunId: newRun.id },
        comparisons,
      );
      await this.recountProgressOnVersion(
        { courseId, studentId, courseVersionId: targetVersion.id, actor },
        transaction,
      );

      if (forcedSwitch) {
        await this.outboxPublisher.publish(
          new CourseVersionSwitchedEvent({
            courseId,
            studentId,
            courseVersionId: targetVersion.id,
            major: targetVersion.major,
            minor: targetVersion.minor,
            actorId: forcedSwitch.actorId,
          }),
          transaction,
        );
      }
    });
  }

  /**
   * A forced switch only replaces a run in progress. Read under the learner's lock, so a learner
   * who completed meanwhile keeps their completion instead of being put into a repetition.
   */
  private assertForcedSwitchApplies(
    switchPlan: CourseVersionSwitchPlan,
    targetVersion: SwitchTargetVersion,
  ) {
    if (!switchPlan.closesSourceRun) {
      throw new ConflictException("courseVersion.errors.learnerCompletedVersion");
    }
    if (switchPlan.sourceMajor >= targetVersion.major) {
      throw new ConflictException("courseVersion.errors.alreadyOnNewerVersion");
    }
  }

  private planSwitch(openRuns: OpenRun[]): CourseVersionSwitchPlan {
    const currentRun = openRuns.find(({ kind }) => kind === COURSE_LEARNING_STATE_KINDS.CURRENT);
    const repetitionRun = openRuns.find(
      ({ kind }) => kind === COURSE_LEARNING_STATE_KINDS.REPETITION,
    );

    return match({ currentRun, repetitionRun })
      .with({ repetitionRun: P.nonNullable }, ({ repetitionRun: run }) => ({
        sourceRunId: run.id,
        sourceVersionId: run.courseVersionId,
        sourceMajor: run.major ?? INITIAL_COURSE_VERSION_NUMBER.MAJOR,
        closesSourceRun: true,
        newRunKind: COURSE_LEARNING_STATE_KINDS.REPETITION,
        previousStateId: run.previousStateId,
      }))
      .with({ currentRun: { completedAt: P.string } }, ({ currentRun: run }) => ({
        sourceRunId: run.id,
        sourceVersionId: run.courseVersionId,
        sourceMajor: run.major ?? INITIAL_COURSE_VERSION_NUMBER.MAJOR,
        closesSourceRun: false,
        newRunKind: COURSE_LEARNING_STATE_KINDS.REPETITION,
        previousStateId: run.id,
      }))
      .with({ currentRun: P.nonNullable }, ({ currentRun: run }) => ({
        sourceRunId: run.id,
        sourceVersionId: run.courseVersionId,
        sourceMajor: run.major ?? INITIAL_COURSE_VERSION_NUMBER.MAJOR,
        closesSourceRun: true,
        newRunKind: COURSE_LEARNING_STATE_KINDS.CURRENT,
        previousStateId: null,
      }))
      .otherwise(() => {
        throw new BadRequestException("courseVersion.errors.notStarted");
      });
  }

  /**
   * Copies progress in lessons that are identical in both versions into the new run. The time of
   * the last change is kept, since quiz cooldowns count from it. A quiz still waiting for review
   * stops the switch: its grade could no longer reach the learner's progress.
   */
  private async carryOverIdenticalLessons(
    courseId: UUIDType,
    { switchPlan, newestVersionId, newRunId }: CourseVersionCarryOver,
    comparisons: NewestVersionComparisons,
  ) {
    const { comparison, newestSnapshot, lessonSequenceEnabled } =
      await this.compareWithNewestVersion(
        courseId,
        { sourceVersionId: switchPlan.sourceVersionId, newestVersionId },
        comparisons,
      );
    const newChapterIdByLessonId = new Map(
      newestSnapshot.lessons.map(({ id, chapterId }) => [id, chapterId]),
    );
    const newLessonIdBySourceLessonId = new Map(
      comparison.lessons.flatMap(({ status, publishedLessonId, draftLessonId }) =>
        !isRedoRequiredOnSwitch(status, { lessonSequenceEnabled }) &&
        publishedLessonId &&
        draftLessonId
          ? [[publishedLessonId, draftLessonId] as const]
          : [],
      ),
    );
    const sourceLessonIds = [...newLessonIdBySourceLessonId.keys()];
    if (
      await this.courseVersionRunRepository.hasQuizAwaitingReview(
        switchPlan.sourceRunId,
        sourceLessonIds,
      )
    ) {
      throw new ConflictException("courseVersion.errors.quizAwaitingReview");
    }

    const sourceProgress = await this.courseVersionRunRepository.findRunLessonProgress(
      switchPlan.sourceRunId,
      sourceLessonIds,
    );

    await this.courseVersionRunRepository.insertLessonProgress(
      sourceProgress.flatMap(({ id: _id, createdAt: _createdAt, ...row }) => {
        const newLessonId = newLessonIdBySourceLessonId.get(row.lessonId);
        const newChapterId = newLessonId ? newChapterIdByLessonId.get(newLessonId) : undefined;
        if (!newLessonId || !newChapterId) return [];

        return [
          { ...row, lessonId: newLessonId, chapterId: newChapterId, learningStateId: newRunId },
        ];
      }),
    );
    await this.carryOverMediaProgress(
      switchPlan.sourceRunId,
      newRunId,
      newLessonIdBySourceLessonId,
    );
  }

  /** Copies how much of each video and recording the learner has played, matched by its resource. */
  private async carryOverMediaProgress(
    sourceRunId: UUIDType,
    newRunId: UUIDType,
    newLessonIdBySourceLessonId: Map<UUIDType, UUIDType>,
  ) {
    const sourceLessonIds = [...newLessonIdBySourceLessonId.keys()];
    const videoProgress = await this.courseVersionRunRepository.findRunVideoProgress(
      sourceRunId,
      sourceLessonIds,
    );
    const audioProgress = await this.courseVersionRunRepository.findRunAudioProgress(
      sourceRunId,
      sourceLessonIds,
    );
    const newLessonLinks = await this.courseVersionRunRepository.findLessonAttachmentLinks([
      ...newLessonIdBySourceLessonId.values(),
    ]);
    const moveToNewRun = <Progress extends LessonMediaProgress>(
      progressRows: LessonMediaProgressOfResource<Progress>[],
    ) =>
      moveMediaProgressToRun(progressRows, {
        newRunId,
        newLessonIdBySourceLessonId,
        newLessonLinks,
      });

    await this.courseVersionRunRepository.insertVideoProgress(moveToNewRun(videoProgress));
    await this.courseVersionRunRepository.insertAudioProgress(moveToNewRun(audioProgress));
  }

  private async recountProgressOnVersion(
    { courseId, studentId, courseVersionId, actor }: CourseVersionProgressRecount,
    transaction: DatabasePg,
  ) {
    const versionChapters =
      await this.courseVersionRunRepository.findChaptersOfVersion(courseVersionId);

    for (const chapter of versionChapters) {
      await this.courseCompletionService.refreshChapterProgress({
        courseId,
        chapterId: chapter.id,
        studentId,
        lessonCount: chapter.lessonCount,
        actor,
        dbInstance: transaction,
      });
    }

    await this.courseCompletionService.refreshCourseCompletion({
      courseId,
      studentId,
      actor,
      recountReason: COURSE_PROGRESS_RECOUNT_REASONS.COURSE_CONTENT_CHANGED,
      dbInstance: transaction,
    });
  }

  /** Reused for a short while, since the learner's banner asks for it on every course visit. */
  private async countLessonsToRedo(
    courseId: UUIDType,
    learnerVersion: CourseVersionRevisionReference,
    newestVersion: CourseVersionRevisionReference,
    comparisons: NewestVersionComparisons = new Map(),
  ) {
    const cacheKey = `course-version:lessons-to-redo:${learnerVersion.id}:${learnerVersion.minor}:${newestVersion.id}:${newestVersion.minor}`;
    const cachedCount = await this.readCachedLessonsToRedo(cacheKey);
    if (cachedCount !== null) return cachedCount;

    const { comparison, lessonSequenceEnabled } = await this.compareWithNewestVersion(
      courseId,
      { sourceVersionId: learnerVersion.id, newestVersionId: newestVersion.id },
      comparisons,
    );
    const lessonsToRedoCount = comparison.lessons.filter(({ status }) =>
      isRedoRequiredOnSwitch(status, { lessonSequenceEnabled }),
    ).length;

    await this.cacheLessonsToRedo(cacheKey, lessonsToRedoCount);
    return lessonsToRedoCount;
  }

  private async readCachedLessonsToRedo(cacheKey: string) {
    try {
      return (await this.cache.get<number>(cacheKey)) ?? null;
    } catch {
      return null;
    }
  }

  private async cacheLessonsToRedo(cacheKey: string, lessonsToRedoCount: number) {
    try {
      await this.cache.set(cacheKey, lessonsToRedoCount, LESSONS_TO_REDO_CACHE_TTL_MS);
    } catch {
      // A cache outage only costs another comparison.
    }
  }

  /** Compares the two versions once per operation; later asks reuse the first comparison. */
  private compareWithNewestVersion(
    courseId: UUIDType,
    { sourceVersionId, newestVersionId }: CourseVersionPair,
    comparisons: NewestVersionComparisons,
  ) {
    const comparisonKey = `${sourceVersionId}:${newestVersionId}`;
    const knownComparison = comparisons.get(comparisonKey);
    if (knownComparison) return knownComparison;

    const newComparison = this.buildNewestVersionComparison(courseId, {
      sourceVersionId,
      newestVersionId,
    });
    comparisons.set(comparisonKey, newComparison);
    newComparison.catch(() => comparisons.delete(comparisonKey));
    return newComparison;
  }

  private async buildNewestVersionComparison(
    courseId: UUIDType,
    { sourceVersionId, newestVersionId }: CourseVersionPair,
  ): Promise<NewestVersionComparison> {
    const sourceCourse = await this.courseTransferSnapshotService.findSourceCourse(courseId);
    if (!sourceCourse) throw new NotFoundException("courseVersion.errors.courseNotFound");

    const sourceSnapshot = await this.courseTransferSnapshotService.buildSourceSnapshot(
      sourceCourse,
      exactCourseVersionViewer(sourceVersionId),
    );
    const newestSnapshot = await this.courseTransferSnapshotService.buildSourceSnapshot(
      sourceCourse,
      exactCourseVersionViewer(newestVersionId),
    );
    if (!sourceSnapshot || !newestSnapshot) {
      throw new Error(`Course ${courseId} content could not be read for a version switch`);
    }

    return {
      comparison: compareCourseVersions(sourceSnapshot, newestSnapshot),
      newestSnapshot,
      lessonSequenceEnabled: sourceCourse.settings.lessonSequenceEnabled,
    };
  }

  private async findForcedTargetVersion(
    courseId: UUIDType,
    targetVersionId: UUIDType,
  ): Promise<SwitchTargetVersion> {
    const targetVersion = await this.courseVersionRepository.findPublishedVersionOfCourse(
      courseId,
      targetVersionId,
    );
    if (!targetVersion || targetVersion.major === null) {
      throw new NotFoundException("courseVersion.errors.notFound");
    }

    return {
      id: targetVersion.id,
      major: targetVersion.major,
      minor: targetVersion.minor ?? INITIAL_COURSE_VERSION_NUMBER.MINOR,
    };
  }

  private async findNewestVersion(courseId: UUIDType): Promise<SwitchTargetVersion> {
    const newestVersion = await this.courseVersionRepository.findLatestPublishedVersion(courseId);
    if (!newestVersion || newestVersion.major === null) {
      throw new NotFoundException("courseVersion.errors.courseNotFound");
    }

    return { id: newestVersion.id, major: newestVersion.major, minor: newestVersion.minor ?? 0 };
  }

  private findActiveRun(openRuns: OpenRun[]) {
    return (
      openRuns.find(({ kind }) => kind === COURSE_LEARNING_STATE_KINDS.REPETITION) ??
      openRuns.find(({ kind }) => kind === COURSE_LEARNING_STATE_KINDS.CURRENT)
    );
  }
}
