import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { COURSE_VERSION_STATUSES } from "@repo/shared";

import { SettingsService } from "src/settings/settings.service";

import { INITIAL_COURSE_VERSION_NUMBER } from "./course-version.constants";
import { CourseVersionRepository } from "./course-version.repository";

import type { CourseVersionSummary } from "./course-version.types";
import type { DatabasePg, UUIDType } from "src/common";

@Injectable()
export class CourseVersionService {
  constructor(
    private readonly courseVersionRepository: CourseVersionRepository,
    private readonly settingsService: SettingsService,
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

  /** The version that authoring writes new content into: the draft, or the current version. */
  async getAuthoringVersionId(courseId: UUIDType, dbInstance?: DatabasePg) {
    const draftVersionId = await this.courseVersionRepository.findDraftVersionId(
      courseId,
      dbInstance,
    );

    return draftVersionId ?? this.getCurrentPublishedVersionId(courseId, dbInstance);
  }

  async hasDraft(courseId: UUIDType, dbInstance?: DatabasePg) {
    return Boolean(await this.courseVersionRepository.findDraftVersionId(courseId, dbInstance));
  }

  /** Allows adding content to a course only where the content guard allows it. */
  async assertCourseContentWritable(courseId: UUIDType) {
    const authoringVersionId = await this.getAuthoringVersionId(courseId);
    const authoringVersion = await this.courseVersionRepository.findVersionById(authoringVersionId);

    if (!authoringVersion) throw new NotFoundException("courseVersion.errors.notFound");
    await this.assertVersionContentWritable(authoringVersion);
  }

  async assertChapterContentWritable(chapterId: UUIDType) {
    const version = await this.courseVersionRepository.findVersionOfChapter(chapterId);

    if (!version) throw new NotFoundException("courseVersion.errors.notFound");
    await this.assertVersionContentWritable(version);
  }

  async assertLessonContentWritable(lessonId: UUIDType) {
    const version = await this.courseVersionRepository.findVersionOfLesson(lessonId);

    if (!version) throw new NotFoundException("courseVersion.errors.notFound");
    await this.assertVersionContentWritable(version);
  }

  /**
   * Content is written to the draft. Without a draft, the current version may still be changed in
   * place while versioning is off or while no learner has started it. Older versions never change.
   */
  private async assertVersionContentWritable(version: CourseVersionSummary) {
    if (version.status === COURSE_VERSION_STATUSES.DRAFT) return;

    const draftVersionId = await this.courseVersionRepository.findDraftVersionId(version.courseId);
    if (draftVersionId) throw new ConflictException("courseVersion.errors.editDraftInstead");

    const currentVersionId = await this.getCurrentPublishedVersionId(version.courseId);
    if (version.id !== currentVersionId) {
      throw new ConflictException("courseVersion.errors.versionFrozen");
    }

    const { courseVersioningEnabled } = await this.settingsService.getGlobalSettings();
    if (!courseVersioningEnabled) return;

    if (await this.courseVersionRepository.hasLearnerRuns(version.id)) {
      throw new ConflictException("courseVersion.errors.draftRequired");
    }
  }
}
