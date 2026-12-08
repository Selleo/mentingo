import { faker } from "@faker-js/faker";
import { ENTITY_TYPES, LESSON_TYPES, SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";

import { buildJsonbFieldWithMultipleEntries } from "src/common/helpers/sqlHelpers";
import { lessons } from "src/storage/schema";

import { createCourseFactory } from "../factory/course.factory";
import { createResourceEntityFactory, createResourceFactory } from "../factory/resource.factory";

import { COURSE_ENROLLMENT_TABLES } from "./course-enrollment";
import { createLessonHelpers } from "./lesson";

import type { truncateTables } from "./test-helpers";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { LessonTypes } from "src/lesson/lesson.type";
import type { CourseTest } from "test/factory/course.factory";

export const LESSON_MEDIA_NODE_TYPES = {
  AUDIO: "audio",
  VIDEO: "video",
} as const;

export type LessonMediaNodeType =
  (typeof LESSON_MEDIA_NODE_TYPES)[keyof typeof LESSON_MEDIA_NODE_TYPES];

export const LESSON_MEDIA_PROGRESS_TABLES: Parameters<typeof truncateTables>[1] = [
  "lesson_audio_progress",
  "lesson_video_progress",
  "resource_entity",
  "resources",
  ...COURSE_ENROLLMENT_TABLES,
];

export type MediaLessonArrangement = {
  nodeType: LessonMediaNodeType;
  resourceContentType: string;
  durationSeconds: number;
  courseSettings?: Partial<CourseTest["settings"]>;
  lessonType?: LessonTypes;
  enrollStudent?: boolean;
};

type RunInTenant = <T>(fn: () => Promise<T>) => Promise<T>;

const mediaNodeHtml = (nodeType: LessonMediaNodeType, resourceEntityId: UUIDType) =>
  `<div data-node-type="${nodeType}" data-src="/api/lesson/lesson-resource/${resourceEntityId}"></div>`;

/** Seeds a lesson whose content embeds one media node backed by a lesson resource. */
export const createLessonMediaProgressHelpers = ({
  app,
  db,
  runInTenant,
}: {
  app: INestApplication;
  db: DatabasePg;
  runInTenant: RunInTenant;
}) => {
  const lessonHelpers = createLessonHelpers({ app, db, runInTenant });

  const arrangeMediaLesson = async ({
    nodeType,
    resourceContentType,
    durationSeconds,
    courseSettings = {},
    lessonType = LESSON_TYPES.CONTENT,
    enrollStudent = true,
  }: MediaLessonArrangement) => {
    const admin = await lessonHelpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const student = await lessonHelpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT);
    const resourceEntityId = faker.string.uuid();

    const { course, chapters } = await lessonHelpers.arrangeCourseWithContent({
      authorId: admin.user.id,
      contentShape: [{ lessonTypes: [lessonType] }],
      course: {
        settings: { ...createCourseFactory(db).build().settings, ...courseSettings },
      },
    });
    const [lesson] = chapters[0].lessons;

    await runInTenant(async () => {
      await db
        .update(lessons)
        .set({
          description: buildJsonbFieldWithMultipleEntries({
            [SUPPORTED_LANGUAGES.EN]: mediaNodeHtml(nodeType, resourceEntityId),
          }),
        })
        .where(eq(lessons.id, lesson.id));

      const resource = await createResourceFactory(db).create({
        contentType: resourceContentType,
        reference: `lesson/${resourceEntityId}`,
        metadata: { durationSeconds },
      });

      await createResourceEntityFactory(db).create({
        id: resourceEntityId,
        resourceId: resource.id,
        entityId: lesson.id,
        entityType: ENTITY_TYPES.LESSON,
      });
    });

    if (enrollStudent) {
      await request(app.getHttpServer())
        .post(`/api/course/${course.id}/enroll-courses`)
        .send({ studentIds: [student.user.id] })
        .set("Cookie", admin.cookies)
        .expect(201);
    }

    return { course, lesson, courseAuthor: admin, student, resourceEntityId };
  };

  const findLessonCompletedAt = async (studentId: UUIDType, courseId: UUIDType) => {
    const { lessonProgress } = await lessonHelpers.findStudentCourseProgress(studentId, courseId);

    return lessonProgress[0]?.completedAt ?? null;
  };

  return { ...lessonHelpers, arrangeMediaLesson, findLessonCompletedAt };
};
