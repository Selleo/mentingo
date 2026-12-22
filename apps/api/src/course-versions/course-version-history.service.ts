import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";

import { canUpdateCourseByAuthor } from "src/common/permissions/course-permission.utils";

import { INITIAL_COURSE_VERSION_NUMBER } from "./course-version.constants";
import { CourseVersionRepository } from "./course-version.repository";

import type {
  CourseVersionHistory,
  CourseVersionHistoryEntry,
} from "./schemas/course-version.schema";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

/** Database timestamps come back in Postgres format, which not every browser parses. */
const toIsoTimestamp = (timestamp: string) => new Date(timestamp).toISOString();

type VersionedCourse = Awaited<ReturnType<CourseVersionRepository["findCourseVersioningSubject"]>>;

/** Lets editors look back at a course's published versions. */
@Injectable()
export class CourseVersionHistoryService {
  constructor(private readonly courseVersionRepository: CourseVersionRepository) {}

  /** Every published version, newest first, with its wording fixes and the learners on it. */
  async getVersionHistory(
    courseId: UUIDType,
    actor: CurrentUserType,
  ): Promise<CourseVersionHistory> {
    const course = await this.courseVersionRepository.findCourseVersioningSubject(courseId);
    this.assertCanViewCourseVersions(course, actor);

    const versions =
      await this.courseVersionRepository.findPublishedVersionsWithPublisher(courseId);
    const revisions = await this.courseVersionRepository.findRevisionsOfCourse(courseId);
    const learnerCounts = await this.courseVersionRepository.countLearnersPerVersion(courseId);

    const currentVersionId = versions[0]?.id;
    const learnerCountByVersionId = new Map(
      learnerCounts.map(({ courseVersionId, learnerCount }) => [courseVersionId, learnerCount]),
    );

    return {
      versions: versions.flatMap((version): CourseVersionHistoryEntry[] => {
        if (!version.publishedAt || version.major === null) return [];

        return [
          {
            id: version.id,
            major: version.major,
            minor: version.minor ?? INITIAL_COURSE_VERSION_NUMBER.MINOR,
            publishedAt: toIsoTimestamp(version.publishedAt),
            publishedByName: version.publishedByName,
            isCurrent: version.id === currentVersionId,
            learnerCount: learnerCountByVersionId.get(version.id) ?? 0,
            revisions: revisions
              .filter(({ courseVersionId }) => courseVersionId === version.id)
              .map(({ minor, publishedAt, publishedByName }) => ({
                minor,
                publishedAt: toIsoTimestamp(publishedAt),
                publishedByName,
              })),
          },
        ];
      }),
    };
  }

  private assertCanViewCourseVersions(
    course: VersionedCourse,
    actor: CurrentUserType,
  ): asserts course is NonNullable<VersionedCourse> {
    if (!course) throw new NotFoundException("courseVersion.errors.courseNotFound");
    if (!canUpdateCourseByAuthor(actor, course.authorId)) {
      throw new ForbiddenException("courseVersion.errors.manageAccessRequired");
    }
  }
}
