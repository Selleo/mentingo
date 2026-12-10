import { Injectable } from "@nestjs/common";

import { INITIAL_COURSE_VERSION_NUMBER } from "./course-version.constants";
import { CourseVersionRepository } from "./course-version.repository";

import type { DatabasePg, UUIDType } from "src/common";

@Injectable()
export class CourseVersionService {
  constructor(private readonly courseVersionRepository: CourseVersionRepository) {}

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

  /**
   * The version that authoring writes new content into. Until drafts exist this is the current
   * published version; once they do, it becomes the course's draft.
   */
  async getAuthoringVersionId(courseId: UUIDType, dbInstance?: DatabasePg) {
    return this.getCurrentPublishedVersionId(courseId, dbInstance);
  }
}
