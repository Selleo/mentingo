import { Inject, Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { chaptersOfAllVersionsOfCourses } from "src/course-versions/course-version.sql";
import { DB } from "src/storage/db/db.providers";
import { chapters, courses } from "src/storage/schema";

import type { UUIDType } from "src/common";

@Injectable()
export class FeatureSettingsRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async findCoursePublication(courseId: UUIDType) {
    const [course] = await this.db
      .select({ id: courses.id, status: courses.status, isArchived: courses.isArchived })
      .from(courses)
      .where(eq(courses.id, courseId));

    return course;
  }

  async withdrawFreeCourseFreemiumChapters(dbInstance: DatabasePg = this.db) {
    await dbInstance
      .update(chapters)
      .set({ isFreemium: false, updatedAt: new Date().toISOString() })
      .where(
        chaptersOfAllVersionsOfCourses(
          dbInstance.select({ id: courses.id }).from(courses).where(eq(courses.priceInCents, 0)),
        ),
      );
  }
}
