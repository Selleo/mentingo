import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { COURSE_VERSION_CHANGE_KINDS, LESSON_VERSION_CHANGE_STATUSES } from "@repo/shared";
import { COURSE_ORIGIN_TYPES, COURSE_TYPE, type SupportedLanguages } from "@repo/shared";
import { match } from "ts-pattern";

import { canUpdateCourseByAuthor } from "src/common/permissions/course-permission.utils";
import { COURSE_TRANSFER_MODES } from "src/course-transfer/course-transfer.constants";
import { CourseTransferSnapshotService } from "src/course-transfer/services/course-transfer-snapshot.service";
import { CourseTransferService } from "src/course-transfer/services/course-transfer.service";
import { CourseDurationService } from "src/courses/duration/course-duration.service";
import {
  CourseDraftDiscardedEvent,
  CourseDraftStartedEvent,
  CourseVersionPublishedEvent,
} from "src/events";
import { SEARCH_ENTITY_TYPES } from "src/global-search/global-search.constants";
import { SearchIndexService } from "src/global-search/search-index.service";
import { LocalizationService } from "src/localization/localization.service";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import {
  compareCourseVersions,
  matchDraftRowIds,
  toWordingUpdate,
} from "./comparison/course-version-comparison";
import { isRedoRequiredOnSwitch } from "./course-version-switch.utils";
import { COURSE_CONTENT_WRITE_BLOCKERS, QUESTION_PART_TABLES } from "./course-version.constants";
import { CourseVersionRepository } from "./course-version.repository";
import { COURSE_VERSION_VIEWERS } from "./course-version.sql";

import type {
  CourseDraftChanges,
  CourseVersionNumber,
  CourseVersionOverview,
  StartedCourseDraft,
} from "./schemas/course-version.schema";
import type { DatabasePg, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

type VersionedCourse = Awaited<ReturnType<CourseVersionRepository["findCourseVersioningSubject"]>>;
type CourseDraft = NonNullable<Awaited<ReturnType<CourseVersionRepository["findDraftVersion"]>>>;
type ExpectedPublication = Partial<Pick<CourseVersionNumber, "id" | "minor">>;

/** Starts, publishes and discards a course's draft version. */
@Injectable()
export class CourseVersionLifecycleService {
  constructor(
    private readonly courseVersionRepository: CourseVersionRepository,
    private readonly courseTransferService: CourseTransferService,
    private readonly courseTransferSnapshotService: CourseTransferSnapshotService,
    private readonly localizationService: LocalizationService,
    private readonly courseDurationService: CourseDurationService,
    private readonly searchIndexService: SearchIndexService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  async getVersionOverview(
    courseId: UUIDType,
    actor: CurrentUserType,
  ): Promise<CourseVersionOverview> {
    const course = await this.courseVersionRepository.findCourseVersioningSubject(courseId);
    this.assertCanManageCourseVersions(course, actor);

    const currentVersion = await this.findCurrentVersion(courseId);
    const draft = await this.courseVersionRepository.findDraftVersion(courseId);
    const learnersStarted = await this.courseVersionRepository.hasStartedLearnerRuns(
      currentVersion.id,
    );

    return {
      courseId,
      currentVersion,
      draft: draft ? { id: draft.id, createdAt: draft.createdAt } : null,
      learnersStarted,
      draftRequired: learnersStarted && !draft,
    };
  }

  /**
   * Creates the course's draft by copying its current version. Editors then change the draft;
   * learners keep seeing published versions. Starting a draft that already exists returns it,
   * with its rows matched to the current version's.
   */
  async startDraft(
    courseId: UUIDType,
    actor: CurrentUserType,
    expected?: ExpectedPublication,
  ): Promise<StartedCourseDraft> {
    const draftIdByPublishedId =
      (await this.createDraftUnlessExists(courseId, actor, expected)) ??
      (await this.matchExistingDraftRowIds(courseId));

    return {
      ...(await this.getVersionOverview(courseId, actor)),
      copiedIds: [...draftIdByPublishedId].map(([publishedId, draftId]) => ({
        publishedId,
        draftId,
      })),
    };
  }

  /**
   * Starts the draft when learners have started the current version and there is none yet, so
   * authoring that is about to change content writes into the draft. Courses that cannot have
   * drafts are left as they are. Returns whether this call created the draft.
   */
  async startDraftIfRequired(courseId: UUIDType, actor: CurrentUserType): Promise<boolean> {
    const course = await this.courseVersionRepository.findCourseVersioningSubject(courseId);
    if (!course || !this.canHaveDrafts(course)) return false;
    if (await this.courseVersionRepository.findDraftVersion(courseId)) return false;

    const currentVersion = await this.findCurrentVersion(courseId);
    if (!(await this.courseVersionRepository.hasStartedLearnerRuns(currentVersion.id)))
      return false;

    return Boolean(await this.createDraftUnlessExists(courseId, actor));
  }

  /**
   * Copies the current version into a new draft and returns the draft ID of every copied row by
   * its published ID; returns null when a draft already existed.
   */
  private async createDraftUnlessExists(
    courseId: UUIDType,
    actor: CurrentUserType,
    expected?: ExpectedPublication,
  ) {
    return this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
      const course = await this.courseVersionRepository.lockCourse(courseId);
      this.assertCanManageCourseVersions(course, actor);
      this.assertCourseCanHaveDrafts(course);

      // Publication can race a delayed response asking an editor to start a draft.
      // Check the original release under the course lock, before copying any rows.
      if (expected?.id !== undefined || expected?.minor !== undefined) {
        const current = await this.findCurrentVersion(courseId);
        if (current.id !== expected.id || current.minor !== expected.minor) {
          throw new ConflictException(COURSE_CONTENT_WRITE_BLOCKERS.VERSION_FROZEN);
        }
      }

      if (await this.courseVersionRepository.findDraftVersion(courseId)) return null;

      const draftVersion = await this.courseVersionRepository.insertDraftVersion(courseId);
      const { copiedIds } = await this.courseTransferService.copyPublishedVersionIntoDraft({
        tenantId: actor.tenantId,
        courseId,
        policy: {
          mode: COURSE_TRANSFER_MODES.VERSION_DRAFT,
          actorId: actor.userId,
          draftVersionId: draftVersion.id,
        },
      });
      await this.outboxPublisher.publish(
        new CourseDraftStartedEvent({ courseId, courseVersionId: draftVersion.id, actor }),
        transaction,
      );
      return copiedIds;
    });
  }

  /**
   * Makes the draft the course's new current version. Learners who have not started the course,
   * including enrolled learners who never opened a lesson, are put on it.
   */
  async publishDraft(courseId: UUIDType, actor: CurrentUserType): Promise<CourseVersionOverview> {
    await this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
      await this.courseVersionRepository.lockCourseLearningWrites(courseId);
      const { course, draft } = await this.lockDraftAndCourse(courseId, actor);

      const { comparison } = await this.compareDraftWithCurrentVersion(courseId);
      if (
        comparison.kind === COURSE_VERSION_CHANGE_KINDS.NONE &&
        !this.changesLocales(course, draft)
      ) {
        throw new ConflictException("courseVersion.errors.noChanges");
      }

      await this.publishDraftLocales(course, draft, transaction);
      const previousVersion = await this.findCurrentVersion(courseId);
      const publishedVersion = await this.courseVersionRepository.publishDraftVersion({
        versionId: draft.id,
        major: previousVersion.major + 1,
        publishedById: actor.userId,
      });
      if (!publishedVersion) throw new NotFoundException("courseVersion.errors.draftNotFound");

      await this.courseVersionRepository.moveUnstartedRunsToVersion(courseId, publishedVersion.id);
      await this.courseVersionRepository.refreshCourseChapterCount(courseId);
      await this.courseDurationService.refreshCourseDurationEstimates(courseId);
      await this.searchIndexService.refreshLessons(
        await this.courseVersionRepository.findLessonIdsOfVersion(publishedVersion.id),
        transaction,
      );

      await this.outboxPublisher.publish(
        new CourseVersionPublishedEvent({
          tenantId: actor.tenantId,
          courseId,
          courseVersionId: publishedVersion.id,
          major: previousVersion.major + 1,
          minor: 0,
          publicationKind: COURSE_VERSION_CHANGE_KINDS.STRUCTURAL,
          actor,
          publishedAt: new Date().toISOString(),
        }),
        transaction,
      );
    });

    return this.getVersionOverview(courseId, actor);
  }

  /** Deletes the draft and everything in it; published versions are untouched. */
  async discardDraft(courseId: UUIDType, actor: CurrentUserType): Promise<CourseVersionOverview> {
    await this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
      const { draft } = await this.lockDraftAndCourse(courseId, actor);

      await this.removeDraft(draft, transaction);
      await this.outboxPublisher.publish(
        new CourseDraftDiscardedEvent({ courseId, courseVersionId: draft.id, actor }),
        transaction,
      );
    });

    return this.getVersionOverview(courseId, actor);
  }

  /** Lists what the draft changes against the current version, lesson by lesson. */
  async getDraftChanges(
    courseId: UUIDType,
    language: SupportedLanguages,
    actor: CurrentUserType,
  ): Promise<CourseDraftChanges> {
    const course = await this.courseVersionRepository.findCourseVersioningSubject(courseId);
    this.assertCanManageCourseVersions(course, actor);

    const draft = await this.courseVersionRepository.findDraftVersion(courseId);
    if (!draft) throw new NotFoundException("courseVersion.errors.draftNotFound");

    const { comparison, baseLanguage, lessonSequenceEnabled } =
      await this.compareDraftWithCurrentVersion(courseId);

    return {
      kind: comparison.kind,
      chaptersChanged: comparison.chaptersChanged,
      localesChanged: this.changesLocales(course, draft),
      wordingChangeCount: comparison.wordingChanges.length,
      lessons: comparison.lessons.map((lesson) => ({
        lineageId: lesson.lineageId,
        publishedLessonId: lesson.publishedLessonId,
        draftLessonId: lesson.draftLessonId,
        title: lesson.title
          ? (this.localizationService.getLocalizedValue(lesson.title, language, baseLanguage) ??
            null)
          : null,
        status: lesson.status,
        redoRequiredOnSwitch: isRedoRequiredOnSwitch(lesson.status, { lessonSequenceEnabled }),
      })),
    };
  }

  /**
   * Applies a wording-only draft to the current version in place (x.y becomes x.y+1), records the
   * replaced text and removes the draft. Learners on the current version see the fix at once.
   */
  async publishDraftWording(
    courseId: UUIDType,
    actor: CurrentUserType,
  ): Promise<CourseVersionOverview> {
    await this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
      const { course, draft } = await this.lockDraftAndCourse(courseId, actor);

      const { comparison } = await this.compareDraftWithCurrentVersion(courseId);
      match(comparison.kind)
        .with(COURSE_VERSION_CHANGE_KINDS.WORDING, () => undefined)
        .with(COURSE_VERSION_CHANGE_KINDS.STRUCTURAL, () => {
          throw new ConflictException("courseVersion.errors.structuralChanges");
        })
        .with(COURSE_VERSION_CHANGE_KINDS.NONE, () => {
          throw new ConflictException("courseVersion.errors.noChanges");
        })
        .exhaustive();
      if (this.changesLocales(course, draft)) {
        throw new ConflictException("courseVersion.errors.languagesNeedNewVersion");
      }

      const localesChanged = await this.publishDraftLocales(course, draft, transaction);
      const currentVersion = await this.findCurrentVersion(courseId);
      const minor = currentVersion.minor + 1;

      for (const wordingChange of comparison.wordingChanges) {
        await this.courseVersionRepository.updateWordingField(toWordingUpdate(wordingChange));
      }
      await this.courseVersionRepository.insertRevision({
        courseVersionId: currentVersion.id,
        minor,
        publishedById: actor.userId,
        changes: comparison.wordingChanges,
      });
      await this.courseVersionRepository.updateVersionMinor(currentVersion.id, minor);
      await this.removeDraft(draft, transaction);

      await this.courseDurationService.refreshCourseDurationEstimates(courseId);
      const rewordedLessonIds = comparison.lessons.flatMap(({ status, publishedLessonId }) =>
        status === LESSON_VERSION_CHANGE_STATUSES.WORDING && publishedLessonId
          ? [publishedLessonId]
          : [],
      );
      const lessonIdsToReindex = await match(localesChanged)
        .with(true, () => this.courseVersionRepository.findLessonIdsOfVersion(currentVersion.id))
        .with(false, () => rewordedLessonIds)
        .exhaustive();
      await this.searchIndexService.refreshLessons(lessonIdsToReindex, transaction);
      await this.outboxPublisher.publish(
        new CourseVersionPublishedEvent({
          tenantId: actor.tenantId,
          courseId,
          courseVersionId: currentVersion.id,
          major: currentVersion.major,
          minor,
          publicationKind: COURSE_VERSION_CHANGE_KINDS.WORDING,
          actor,
          publishedAt: new Date().toISOString(),
        }),
        transaction,
      );
    });

    return this.getVersionOverview(courseId, actor);
  }

  private async compareDraftWithCurrentVersion(courseId: UUIDType) {
    const { sourceCourse, publishedSnapshot, draftSnapshot } =
      await this.readCurrentVersionAndDraft(courseId);

    return {
      comparison: compareCourseVersions(publishedSnapshot, draftSnapshot),
      baseLanguage: sourceCourse.baseLanguage,
      lessonSequenceEnabled: sourceCourse.settings.lessonSequenceEnabled,
    };
  }

  private async matchExistingDraftRowIds(courseId: UUIDType) {
    const { publishedSnapshot, draftSnapshot } = await this.readCurrentVersionAndDraft(courseId);
    return matchDraftRowIds(publishedSnapshot, draftSnapshot);
  }

  private async readCurrentVersionAndDraft(courseId: UUIDType) {
    const draft = await this.courseVersionRepository.findDraftVersion(courseId);
    if (!draft) throw new NotFoundException("courseVersion.errors.draftNotFound");

    const sourceCourse = await this.courseTransferSnapshotService.findSourceCourse(courseId);
    if (!sourceCourse) throw new NotFoundException("courseVersion.errors.courseNotFound");

    const publishedSnapshot = await this.courseTransferSnapshotService.buildSourceSnapshot(
      sourceCourse,
      COURSE_VERSION_VIEWERS.PUBLISHED,
    );
    const draftSnapshot = await this.courseTransferSnapshotService.buildSourceSnapshot(
      sourceCourse,
      COURSE_VERSION_VIEWERS.AUTHORING,
    );
    if (!publishedSnapshot || !draftSnapshot) {
      throw new Error(`Course ${courseId} content could not be read for comparison`);
    }

    return { sourceCourse, publishedSnapshot, draftSnapshot };
  }

  private changesLocales(course: NonNullable<VersionedCourse>, draft: CourseDraft) {
    const { pendingAvailableLocales } = draft;
    if (!pendingAvailableLocales) return false;

    return (
      pendingAvailableLocales.length !== course.availableLocales.length ||
      pendingAvailableLocales.some((language) => !course.availableLocales.includes(language))
    );
  }

  /** Makes the draft's languages the course's; tells whether the draft had changed them. */
  private async publishDraftLocales(
    course: NonNullable<VersionedCourse>,
    draft: CourseDraft,
    transaction: DatabasePg,
  ) {
    const { pendingAvailableLocales } = draft;
    if (!pendingAvailableLocales) return false;

    await this.courseVersionRepository.updateCourseLocales({
      courseId: course.id,
      availableLocales: pendingAvailableLocales,
      removedLanguages: course.availableLocales.filter(
        (language) => !pendingAvailableLocales.includes(language),
      ),
    });
    await this.searchIndexService.refreshCourse(course.id, transaction);
    return true;
  }

  /**
   * Locks the draft and its content before the course row, the order editors take them in, so a
   * publish or discard does not deadlock with an edit that refreshes the course's totals. Saves to
   * the draft wait until the caller's transaction ends, so what is compared is what is published.
   */
  private async lockDraftAndCourse(courseId: UUIDType, actor: CurrentUserType) {
    this.assertCanManageCourseVersions(
      await this.courseVersionRepository.findCourseVersioningSubject(courseId),
      actor,
    );

    const draft = await this.courseVersionRepository.findDraftVersion(courseId);
    if (!draft) throw new NotFoundException("courseVersion.errors.draftNotFound");

    await this.courseVersionRepository.lockVersion(draft.id);
    await this.holdDraftEdits(draft.id);
    const course = await this.courseVersionRepository.lockCourse(courseId);
    this.assertCanManageCourseVersions(course, actor);

    const lockedDraft = await this.courseVersionRepository.findDraftVersion(courseId);
    if (lockedDraft?.id !== draft.id) {
      throw new NotFoundException("courseVersion.errors.draftNotFound");
    }

    return { course, draft: lockedDraft };
  }

  /**
   * Makes edits to the draft's chapters, lessons, quizzes and their questions' parts wait until
   * the publish ends, so an edit is either in the compared draft or arrives after the draft is
   * gone, never lost between.
   */
  private async holdDraftEdits(draftVersionId: UUIDType) {
    await this.courseVersionRepository.lockChaptersOfVersion(draftVersionId);
    await this.courseVersionRepository.lockLessonsOfVersion(draftVersionId);
    await this.courseVersionRepository.lockAssessmentsOfVersion(draftVersionId);
    await this.courseVersionRepository.lockQuestionsOfVersion(draftVersionId);
    for (const questionPartTable of QUESTION_PART_TABLES) {
      await this.courseVersionRepository.lockQuestionPartsOfVersion(
        questionPartTable,
        draftVersionId,
      );
    }
    await this.courseVersionRepository.lockBlankAnswerSetsOfVersion(draftVersionId);
    await this.courseVersionRepository.lockFeedbackRangesOfVersion(draftVersionId);
  }

  /**
   * Deletes a draft with its resource links, SCORM rows and search documents; shared resources
   * and files stay.
   */
  private async removeDraft(draft: CourseDraft, transaction: DatabasePg) {
    await this.searchIndexService.deleteEntityDocumentsByIds(
      SEARCH_ENTITY_TYPES.LESSON,
      await this.courseVersionRepository.findLessonIdsOfVersion(draft.id),
      transaction,
    );
    await this.courseVersionRepository.releaseResourcesOfDraft(draft);
    await this.courseVersionRepository.deleteScormPackagesOfVersion(draft.id);
    await this.courseVersionRepository.deleteVersion(draft.id);
  }

  private async findCurrentVersion(courseId: UUIDType): Promise<CourseVersionNumber> {
    const currentVersion = await this.courseVersionRepository.findLatestPublishedVersion(courseId);

    if (!currentVersion?.publishedAt || currentVersion.major === null) {
      throw new Error(`Course ${courseId} has no published version`);
    }

    return {
      id: currentVersion.id,
      major: currentVersion.major,
      minor: currentVersion.minor ?? 0,
      publishedAt: currentVersion.publishedAt,
    };
  }

  private assertCanManageCourseVersions(
    course: VersionedCourse,
    actor: CurrentUserType,
  ): asserts course is NonNullable<VersionedCourse> {
    if (!course) throw new NotFoundException("courseVersion.errors.courseNotFound");
    if (!canUpdateCourseByAuthor(actor, course.authorId)) {
      throw new ForbiddenException("courseVersion.errors.manageAccessRequired");
    }
  }

  private canHaveDrafts(course: NonNullable<VersionedCourse>) {
    return (
      course.originType !== COURSE_ORIGIN_TYPES.EXPORTED && course.courseType !== COURSE_TYPE.SCORM
    );
  }

  private assertCourseCanHaveDrafts(course: NonNullable<VersionedCourse>) {
    if (course.originType === COURSE_ORIGIN_TYPES.EXPORTED) {
      throw new ForbiddenException("masterCourse.error.exportedCourseReadonly");
    }
    if (course.courseType === COURSE_TYPE.SCORM) {
      throw new BadRequestException("courseVersion.errors.scormCourseNotVersioned");
    }
  }
}
