import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { COURSE_VERSION_STATUSES, type SupportedLanguages } from "@repo/shared";
import { match, P } from "ts-pattern";

import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import {
  COURSE_CONTENT_WRITE_BLOCKERS,
  INITIAL_COURSE_VERSION_NUMBER,
} from "./course-version.constants";
import { CourseVersionRepository } from "./course-version.repository";

import type {
  CompletedCourseVersion,
  CourseContentWriteBlocker,
  CourseContentWriteTarget,
  CourseVersionSummary,
} from "./course-version.types";
import type { DatabasePg, UUIDType } from "src/common";

@Injectable()
export class CourseVersionService {
  constructor(
    private readonly courseVersionRepository: CourseVersionRepository,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
  ) {}

  /** Creates the published 1.0 version every new course starts with. */
  async createInitialVersion(
    courseId: UUIDType,
    publishedById: UUIDType | null,
    dbInstance?: DatabasePg,
  ) {
    return this.courseVersionRepository.insertPublishedVersion(
      {
        courseId,
        major: INITIAL_COURSE_VERSION_NUMBER.MAJOR,
        minor: INITIAL_COURSE_VERSION_NUMBER.MINOR,
        publishedById,
      },
      dbInstance,
    );
  }

  /** The version learners who start the course now are put on. */
  async getCurrentPublishedVersionId(courseId: UUIDType, dbInstance?: DatabasePg) {
    const currentVersionId = await this.courseVersionRepository.findLatestPublishedVersionId(
      courseId,
      dbInstance,
    );

    if (!currentVersionId) {
      throw new Error(`Course ${courseId} has no published version`);
    }

    return currentVersionId;
  }

  async getCurrentPublishedVersion(courseId: UUIDType, dbInstance?: DatabasePg) {
    const currentVersion = await this.courseVersionRepository.findLatestPublishedVersion(
      courseId,
      dbInstance,
    );

    if (!currentVersion) {
      throw new Error(`Course ${courseId} has no published version`);
    }

    return currentVersion;
  }

  /** The version that authoring writes new content into: the draft, or the current version. */
  async getAuthoringVersionId(courseId: UUIDType, dbInstance?: DatabasePg) {
    const draftVersionId = await this.courseVersionRepository.findDraftVersionId(
      courseId,
      dbInstance,
    );

    return draftVersionId ?? this.getCurrentPublishedVersionId(courseId, dbInstance);
  }

  /**
   * The version a learner completed, for their certificate. A completion from before the version
   * was published (before versioning started) has no version.
   */
  async getCompletedVersion(
    courseId: UUIDType,
    studentId: UUIDType,
    completedAt: Date,
    dbInstance?: DatabasePg,
  ): Promise<CompletedCourseVersion> {
    const completedRunVersion = await this.courseVersionRepository.findCompletedRunVersion(
      { courseId, studentId, completedAt },
      dbInstance,
    );
    const completedBeforeVersioning =
      !completedRunVersion?.publishedAt ||
      completedAt.getTime() < new Date(completedRunVersion.publishedAt).getTime();

    if (!completedRunVersion || completedBeforeVersioning) {
      return { courseVersionNumber: null };
    }

    return {
      courseVersionNumber: `${completedRunVersion.major}.${completedRunVersion.minor}`,
    };
  }

  /** Rejects version IDs that are drafts or belong to another course. */
  async assertPublishedVersionOfCourse(courseId: UUIDType, versionId: UUIDType) {
    const version = await this.courseVersionRepository.findPublishedVersionOfCourse(
      courseId,
      versionId,
    );

    if (!version) throw new NotFoundException("courseVersion.errors.notFound");
  }

  async isPublishedVersion(versionId: UUIDType) {
    const version = await this.courseVersionRepository.findVersionById(versionId);
    return version?.status === COURSE_VERSION_STATUSES.PUBLISHED;
  }

  async hasDraft(courseId: UUIDType, dbInstance?: DatabasePg) {
    return Boolean(await this.courseVersionRepository.findDraftVersionId(courseId, dbInstance));
  }

  /**
   * Gives the draft its own languages when there is a draft, so learners get them only when it is
   * published. Returns false when there is no draft and the course's languages are to change.
   */
  async updateDraftLocales(
    courseId: UUIDType,
    availableLocales: SupportedLanguages[],
    dbInstance?: DatabasePg,
  ) {
    const draftVersionId = await this.courseVersionRepository.findDraftVersionId(
      courseId,
      dbInstance,
    );
    if (!draftVersionId) return false;

    await this.courseVersionRepository.updatePendingAvailableLocales(
      draftVersionId,
      availableLocales,
      dbInstance,
    );
    return true;
  }

  /**
   * Runs a content write in one transaction with the content guard. A write to a published version
   * holds learners' progress writes until it commits, so no learner starts the version between the
   * guard allowing an in-place change and the change landing.
   */
  async runContentWrite<T>(target: CourseContentWriteTarget, write: () => Promise<T>): Promise<T> {
    return this.tenantDbRunnerService.transaction(async () => {
      const version = await this.lockContentWriteVersion(target);

      if (version.status !== COURSE_VERSION_STATUSES.DRAFT) {
        await this.courseVersionRepository.lockCourseLearningWrites(version.courseId);
      }
      await this.assertVersionContentWritable(version);

      return write();
    });
  }

  /**
   * Refuses early, before slow preparation such as an upload, what the content guard would refuse.
   * It holds nothing back, so the write itself still goes through runContentWrite.
   */
  async assertContentWritable(target: CourseContentWriteTarget) {
    await this.assertVersionContentWritable(await this.findContentWriteVersion(target));
  }

  /**
   * Holds the version against publishing or discarding until the write commits. A draft published
   * while the write waited reads as published here, so the write is checked by the rules for a
   * published version instead of slipping into it as a draft edit.
   */
  private async lockContentWriteVersion(target: CourseContentWriteTarget) {
    const { id } = await this.findContentWriteVersion(target);
    const lockedVersion = await this.courseVersionRepository.lockVersionForContentWrite(id);

    if (!lockedVersion) throw new NotFoundException("courseVersion.errors.notFound");
    return lockedVersion;
  }

  private async findContentWriteVersion(target: CourseContentWriteTarget) {
    const version = await match(target)
      .with({ courseId: P.string }, ({ courseId }) => this.findAuthoringVersion(courseId))
      .with({ chapterId: P.string }, ({ chapterId }) =>
        this.courseVersionRepository.findVersionOfChapter(chapterId),
      )
      .with({ lessonId: P.string }, ({ lessonId }) =>
        this.courseVersionRepository.findVersionOfLesson(lessonId),
      )
      .exhaustive();

    if (!version) throw new NotFoundException("courseVersion.errors.notFound");
    return version;
  }

  async canWriteVersionContent(courseVersionId: UUIDType) {
    const version = await this.courseVersionRepository.findVersionById(courseVersionId);

    return !version || (await this.findContentWriteBlocker(version)) === null;
  }

  /** Whether content can be written to the course's authoring version without starting a draft. */
  async canWriteCourseContent(courseId: UUIDType) {
    const authoringVersion = await this.findAuthoringVersion(courseId);

    return (await this.findContentWriteBlocker(authoringVersion)) === null;
  }

  private async findAuthoringVersion(courseId: UUIDType) {
    const authoringVersionId = await this.getAuthoringVersionId(courseId);
    const authoringVersion = await this.courseVersionRepository.findVersionById(authoringVersionId);

    if (!authoringVersion) throw new NotFoundException("courseVersion.errors.notFound");
    return authoringVersion;
  }

  private async assertVersionContentWritable(version: CourseVersionSummary) {
    const blocker = await this.findContentWriteBlocker(version);

    if (blocker) throw new ConflictException(blocker);
  }

  /**
   * Content is written to the draft. Without a draft, the current version may still be changed in
   * place while versioning is off or while no learner has started it. Older versions never change.
   */
  private async findContentWriteBlocker(
    version: CourseVersionSummary,
  ): Promise<CourseContentWriteBlocker | null> {
    if (version.status === COURSE_VERSION_STATUSES.DRAFT) return null;

    const draftVersionId = await this.courseVersionRepository.findDraftVersionId(version.courseId);
    if (draftVersionId) return COURSE_CONTENT_WRITE_BLOCKERS.EDIT_DRAFT_INSTEAD;

    const currentVersionId = await this.getCurrentPublishedVersionId(version.courseId);
    if (version.id !== currentVersionId) return COURSE_CONTENT_WRITE_BLOCKERS.VERSION_FROZEN;

    if (await this.courseVersionRepository.hasStartedLearnerRuns(version.id)) {
      return COURSE_CONTENT_WRITE_BLOCKERS.DRAFT_REQUIRED;
    }

    return null;
  }
}
