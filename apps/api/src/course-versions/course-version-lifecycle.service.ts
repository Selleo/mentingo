import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { COURSE_ORIGIN_TYPES, COURSE_TYPE } from "@repo/shared";

import { canUpdateCourseByAuthor } from "src/common/permissions/course-permission.utils";
import { COURSE_TRANSFER_MODES } from "src/course-transfer/course-transfer.constants";
import { CourseTransferService } from "src/course-transfer/services/course-transfer.service";
import { CourseDurationService } from "src/courses/duration/course-duration.service";
import { CourseVersionPublishedEvent } from "src/events";
import { SearchIndexService } from "src/global-search/search-index.service";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { SettingsService } from "src/settings/settings.service";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { CourseVersionRepository } from "./course-version.repository";

import type {
  CourseVersionNumber,
  CourseVersionOverview,
  PublishCourseDraftBody,
} from "./schemas/course-version.schema";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

type VersionedCourse = Awaited<ReturnType<CourseVersionRepository["findCourseVersioningSubject"]>>;

/** Starts, publishes and discards a course's draft version. */
@Injectable()
export class CourseVersionLifecycleService {
  constructor(
    private readonly courseVersionRepository: CourseVersionRepository,
    private readonly courseTransferService: CourseTransferService,
    private readonly courseDurationService: CourseDurationService,
    private readonly searchIndexService: SearchIndexService,
    private readonly settingsService: SettingsService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly outboxPublisher: OutboxPublisher,
  ) {}

  async getVersionOverview(
    courseId: UUIDType,
    actor: CurrentUserType,
  ): Promise<CourseVersionOverview> {
    const course = await this.courseVersionRepository.findCourseVersioningSubject(courseId);
    this.assertCanManageCourseVersions(course, actor);

    const { courseVersioningEnabled } = await this.settingsService.getGlobalSettings();
    const currentVersion = await this.findCurrentVersion(courseId);
    const draft = await this.courseVersionRepository.findDraftVersion(courseId);
    const learnersStarted = await this.courseVersionRepository.hasLearnerRuns(currentVersion.id);

    return {
      courseId,
      versioningEnabled: courseVersioningEnabled,
      currentVersion,
      draft: draft ?? null,
      learnersStarted,
      draftRequired: courseVersioningEnabled && learnersStarted && !draft,
    };
  }

  /**
   * Creates the course's draft by copying its current version. Editors then change the draft;
   * learners keep seeing published versions. Starting a draft that already exists returns it.
   */
  async startDraft(courseId: UUIDType, actor: CurrentUserType): Promise<CourseVersionOverview> {
    const { courseVersioningEnabled } = await this.settingsService.getGlobalSettings();
    if (!courseVersioningEnabled) {
      throw new BadRequestException("courseVersion.errors.versioningDisabled");
    }

    await this.tenantDbRunnerService.transactionWithHandle(async () => {
      const course = await this.courseVersionRepository.lockCourse(courseId);
      this.assertCanManageCourseVersions(course, actor);
      this.assertCourseCanHaveDrafts(course);

      if (await this.courseVersionRepository.findDraftVersion(courseId)) return;

      const draftVersion = await this.courseVersionRepository.insertDraftVersion(courseId);
      await this.courseTransferService.copyPublishedVersionIntoDraft({
        tenantId: actor.tenantId,
        courseId,
        policy: {
          mode: COURSE_TRANSFER_MODES.VERSION_DRAFT,
          actorId: actor.userId,
          draftVersionId: draftVersion.id,
        },
      });
    });

    return this.getVersionOverview(courseId, actor);
  }

  /** Makes the draft the course's new current version; learners who start from now on get it. */
  async publishDraft(
    courseId: UUIDType,
    body: PublishCourseDraftBody,
    actor: CurrentUserType,
  ): Promise<CourseVersionOverview> {
    await this.tenantDbRunnerService.transactionWithHandle(async (transaction) => {
      const course = await this.courseVersionRepository.lockCourse(courseId);
      this.assertCanManageCourseVersions(course, actor);

      const draft = await this.courseVersionRepository.findDraftVersion(courseId);
      if (!draft) throw new NotFoundException("courseVersion.errors.draftNotFound");

      const previousVersion = await this.findCurrentVersion(courseId);
      const publishedVersion = await this.courseVersionRepository.publishDraftVersion({
        versionId: draft.id,
        major: previousVersion.major + 1,
        publishedById: actor.userId,
        notes: body.notes?.trim() || null,
      });
      if (!publishedVersion) throw new NotFoundException("courseVersion.errors.draftNotFound");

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
          actorId: actor.userId,
          publishedAt: new Date().toISOString(),
        }),
        transaction,
      );
    });

    return this.getVersionOverview(courseId, actor);
  }

  /** Deletes the draft and everything in it; published versions are untouched. */
  async discardDraft(courseId: UUIDType, actor: CurrentUserType): Promise<CourseVersionOverview> {
    await this.tenantDbRunnerService.transactionWithHandle(async () => {
      const course = await this.courseVersionRepository.lockCourse(courseId);
      this.assertCanManageCourseVersions(course, actor);

      const draft = await this.courseVersionRepository.findDraftVersion(courseId);
      if (!draft) throw new NotFoundException("courseVersion.errors.draftNotFound");

      await this.courseVersionRepository.archiveResourcesOfVersion(draft.id);
      await this.courseVersionRepository.deleteScormPackagesOfVersion(draft.id);
      await this.courseVersionRepository.deleteVersion(draft.id);
    });

    return this.getVersionOverview(courseId, actor);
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

  private assertCourseCanHaveDrafts(course: NonNullable<VersionedCourse>) {
    if (course.originType === COURSE_ORIGIN_TYPES.EXPORTED) {
      throw new ForbiddenException("masterCourse.error.exportedCourseReadonly");
    }
    if (course.courseType === COURSE_TYPE.SCORM) {
      throw new BadRequestException("courseVersion.errors.scormCourseNotVersioned");
    }
  }
}
