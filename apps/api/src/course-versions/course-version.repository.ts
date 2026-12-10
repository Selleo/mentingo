import { Inject, Injectable } from "@nestjs/common";
import { COURSE_VERSION_STATUSES } from "@repo/shared";
import { and, desc, eq, sql } from "drizzle-orm";

import { DatabasePg, type UUIDType } from "src/common";
import { DB } from "src/storage/db/db.providers";
import { courseVersions } from "src/storage/schema";

import type { PublishedCourseVersionInsert } from "./course-version.types";

@Injectable()
export class CourseVersionRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async insertPublishedVersion(
    { courseId, major, minor, publishedById }: PublishedCourseVersionInsert,
    dbInstance: DatabasePg = this.db,
  ) {
    const [createdVersion] = await dbInstance
      .insert(courseVersions)
      .values({
        courseId,
        status: COURSE_VERSION_STATUSES.PUBLISHED,
        major,
        minor,
        publishedById,
        publishedAt: sql`CURRENT_TIMESTAMP`,
      })
      .returning({ id: courseVersions.id });

    return createdVersion;
  }

  async findLatestPublishedVersionId(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [latestVersion] = await dbInstance
      .select({ id: courseVersions.id })
      .from(courseVersions)
      .where(
        and(
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.PUBLISHED),
        ),
      )
      .orderBy(desc(courseVersions.major))
      .limit(1);

    return latestVersion?.id;
  }
}
