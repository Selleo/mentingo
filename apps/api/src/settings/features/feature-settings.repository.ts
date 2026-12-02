import { Inject, Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB } from "src/storage/db/db.providers";
import { courses } from "src/storage/schema";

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
}
