import { faker } from "@faker-js/faker";
import { COURSE_VERSION_STATUSES } from "@repo/shared";
import { and, desc, eq } from "drizzle-orm";
import { Factory } from "fishery";

import { INITIAL_COURSE_VERSION_NUMBER } from "src/course-versions/course-version.constants";
import { courseVersions } from "src/storage/schema";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg, UUIDType } from "src/common";

export type CourseVersionTest = InferInsertModel<typeof courseVersions>;

export const createCourseVersionFactory = (db: DatabasePg) =>
  Factory.define<CourseVersionTest, never, InferSelectModel<typeof courseVersions>>(
    ({ onCreate }) => {
      onCreate(async (courseVersion) => {
        const [inserted] = await db.insert(courseVersions).values(courseVersion).returning();

        return inserted;
      });

      return {
        id: faker.string.uuid(),
        courseId: "",
        status: COURSE_VERSION_STATUSES.PUBLISHED,
        major: INITIAL_COURSE_VERSION_NUMBER.MAJOR,
        minor: INITIAL_COURSE_VERSION_NUMBER.MINOR,
        publishedAt: new Date().toISOString(),
      };
    },
  );

/** Returns the course's latest published version, creating 1.0 for courses seeded without one. */
export const ensurePublishedCourseVersionId = async (
  db: DatabasePg,
  courseId: UUIDType,
  tenantId?: UUIDType,
): Promise<UUIDType> => {
  const [latestVersion] = await db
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

  if (latestVersion) return latestVersion.id;

  const createdVersion = await createCourseVersionFactory(db).create({
    courseId,
    ...(tenantId ? { tenantId } : {}),
  });

  return createdVersion.id;
};
