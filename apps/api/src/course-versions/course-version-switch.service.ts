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
import { isRedoRequiredOnSwitch } from "./course-version-switch.utils";
import { LESSONS_TO_REDO_CACHE_TTL_MS } from "./course-version.constants";
import { CourseVersionRepository } from "./course-version.repository";
import { exactCourseVersionViewer } from "./course-version.sql";

import type {
  CourseVersionCarryOver,
  CourseVersionPair,
  CourseVersionProgressRecount,
  CourseVersionRevisionReference,
  CourseVersionSwitchOptions,
  CourseVersionSwitchPlan,
  NewestVersionComparison,
  NewestVersionComparisons,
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
    { forcedByActorId, comparisons = new Map() }: CourseVersionSwitchOptions = {},
  ) {
    if (!(await this.courseVersionRunRepository.hasActiveEnrollment(courseId, studentId))) {
      throw new ForbiddenException("courseVersion.errors.notEnrolled");
    }

    await this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
      await this.courseRepetitionService.lock(courseId, studentId, transaction);

      const newestVersion = await this.findNewestVersion(courseId);
      const openRuns = await this.courseVersionRunRepository.findOpenRuns(courseId, studentId);
      const switchPlan = this.planSwitch(openRuns);

      if (switchPlan.sourceVersionId === newestVersion.id) {
        throw new ConflictException("courseVersion.errors.alreadyOnNewestVersion");
      }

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
        courseVersionId: newestVersion.id,
        studentId,
        kind: switchPlan.newRunKind,
        previousStateId: switchPlan.previousStateId,
      });

      await this.carryOverIdenticalLessons(
        courseId,
        { switchPlan, newestVersionId: newestVersion.id, newRunId: newRun.id },
        comparisons,
      );
      await this.recountProgressOnVersion(
        { courseId, studentId, courseVersionId: newestVersion.id, actor },
        transaction,
      );

      if (forcedByActorId) {
        await this.outboxPublisher.publish(
          new CourseVersionSwitchedEvent({
            courseId,
            studentId,
            courseVersionId: newestVersion.id,
            major: newestVersion.major,
            minor: newestVersion.minor,
            actorId: forcedByActorId,
          }),
          transaction,
        );
      }
    });

    return this.getLearnerVersionStatus(courseId, studentId, comparisons);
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
        closesSourceRun: true,
        newRunKind: COURSE_LEARNING_STATE_KINDS.REPETITION,
        previousStateId: run.previousStateId,
      }))
      .with({ currentRun: { completedAt: P.string } }, ({ currentRun: run }) => ({
        sourceRunId: run.id,
        sourceVersionId: run.courseVersionId,
        closesSourceRun: false,
        newRunKind: COURSE_LEARNING_STATE_KINDS.REPETITION,
        previousStateId: run.id,
      }))
      .with({ currentRun: P.nonNullable }, ({ currentRun: run }) => ({
        sourceRunId: run.id,
        sourceVersionId: run.courseVersionId,
        closesSourceRun: true,
        newRunKind: COURSE_LEARNING_STATE_KINDS.CURRENT,
        previousStateId: null,
      }))
      .otherwise(() => {
        throw new BadRequestException("courseVersion.errors.notStarted");
      });
  }

  /** Copies completion of lessons that are identical in both versions into the new run. */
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
    const sourceProgress = await this.courseVersionRunRepository.findRunLessonProgress(
      switchPlan.sourceRunId,
      [...newLessonIdBySourceLessonId.keys()],
    );

    await this.courseVersionRunRepository.insertLessonProgress(
      sourceProgress.flatMap(
        ({ id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...row }) => {
          const newLessonId = newLessonIdBySourceLessonId.get(row.lessonId);
          const newChapterId = newLessonId ? newChapterIdByLessonId.get(newLessonId) : undefined;
          if (!newLessonId || !newChapterId) return [];

          return [
            { ...row, lessonId: newLessonId, chapterId: newChapterId, learningStateId: newRunId },
          ];
        },
      ),
    );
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

  private async findNewestVersion(courseId: UUIDType) {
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
