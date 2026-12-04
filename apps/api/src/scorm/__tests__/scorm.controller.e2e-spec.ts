import { randomUUID } from "node:crypto";

import {
  SCORM_COMPLETION_STATUS,
  SCORM_PACKAGE_ENTITY_TYPE,
  SCORM_PACKAGE_STATUS,
  SCORM_SUCCESS_STATUS,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import request from "supertest";

import { setJsonbField } from "src/common/helpers/sqlHelpers";
import { UserCourseFinishedEvent } from "src/events/user/user-course-finished.event";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { S3Service } from "src/s3/s3.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import {
  chapters,
  courses,
  lessons,
  scormAttempts,
  scormPackages,
  scormRuntimeState,
  scormScos,
  settings,
  studentChapterProgress,
  studentCourses,
  studentLessonProgress,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createCategoryFactory } from "../../../test/factory/category.factory";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createStudentCourseFactory } from "../../../test/factory/student-course.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import { InMemoryS3Service } from "../../../test/helpers/in-memory-s3-service";
import {
  buildMinimalScormPackage,
  buildMultiScoScormPackage,
  buildPackageWithoutManifest,
  SCORM_FIXTURE_FILENAME,
} from "../../../test/helpers/scorm-packages";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import { SCORM_1_2_VALUE_LIMITS } from "../scorm-runtime.constants";

import {
  INVALID_RUNTIME_COMMITS,
  MAXIMUM_LENGTH_RUNTIME_COMMIT,
} from "./scorm.controller.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg } from "src/common";
import type { UserWithCredentials } from "test/factory/user.factory";

jest.mock("load-esm", () => ({
  loadEsm: jest.fn(async () => ({
    fileTypeFromBuffer: async (buffer: Buffer) => {
      if (buffer.subarray(0, 2).toString("utf-8") === "PK") {
        return { mime: "application/zip", ext: "zip" };
      }

      return undefined;
    },
  })),
}));

const PASSWORD = "Password123@";
describe("ScormController (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let baseDb: DatabasePg;
  let s3Service: InMemoryS3Service;
  let userFactory: ReturnType<typeof createUserFactory>;
  let categoryFactory: ReturnType<typeof createCategoryFactory>;
  let courseFactory: ReturnType<typeof createCourseFactory>;
  let chapterFactory: ReturnType<typeof createChapterFactory>;
  let studentCourseFactory: ReturnType<typeof createStudentCourseFactory>;

  const createAdmin = () =>
    userFactory
      .withCredentials({ password: PASSWORD })
      .withAdminSettings(db)
      .create({ role: SYSTEM_ROLE_SLUGS.ADMIN });

  const createStudent = () =>
    userFactory
      .withCredentials({ password: PASSWORD })
      .withUserSettings(db)
      .create({ role: SYSTEM_ROLE_SLUGS.STUDENT });

  const attachScormPackage = (
    testRequest: request.Test,
    packageBuffer = buildMinimalScormPackage(),
  ) =>
    testRequest.attach("scormPackage", packageBuffer, {
      filename: SCORM_FIXTURE_FILENAME,
      contentType: "application/zip",
    });

  const waitForScormPackageReady = async (packageId: string) => {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const [scormPackage] = await db
        .select()
        .from(scormPackages)
        .where(eq(scormPackages.id, packageId));

      if (scormPackage?.status === SCORM_PACKAGE_STATUS.READY) {
        return scormPackage;
      }

      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    throw new Error(`SCORM package did not become ready: ${packageId}`);
  };

  const importScormCourse = async (admin: UserWithCredentials) => {
    const category = await categoryFactory.create();
    const response = await attachScormPackage(
      request(app.getHttpServer())
        .post("/api/scorm/course")
        .set("Cookie", await cookieFor(admin, app))
        .set("x-playwright-test", "true")
        .field("title", "SCORM API Course")
        .field("description", "Imported through backend API e2e")
        .field("categoryId", category.id)
        .field("language", "en")
        .field("status", "published"),
    );

    expect(response.status).toBe(201);

    const courseId: string = response.body.data.id;
    const [scormPackage] = await db
      .select()
      .from(scormPackages)
      .where(
        and(
          eq(scormPackages.entityType, SCORM_PACKAGE_ENTITY_TYPE.COURSE),
          eq(scormPackages.entityId, courseId),
          eq(scormPackages.language, "en"),
        ),
      );
    await waitForScormPackageReady(scormPackage.id);
    const [sco] = await db.select().from(scormScos).where(eq(scormScos.packageId, scormPackage.id));

    return {
      courseId,
      packageId: scormPackage.id,
      lessonId: sco.lessonId,
      scoId: sco.id,
    };
  };

  const enrollStudent = (studentId: string, courseId: string) =>
    studentCourseFactory.create({ studentId, courseId });

  beforeAll(async () => {
    s3Service = new InMemoryS3Service();
    const e2e = await createE2ETest([
      {
        provide: S3Service,
        useValue: s3Service,
      },
    ]);

    app = e2e.app;
    db = app.get(DB);
    baseDb = app.get(DB_ADMIN);
    userFactory = createUserFactory(db);
    categoryFactory = createCategoryFactory(db);
    courseFactory = createCourseFactory(db);
    chapterFactory = createChapterFactory(db);
    studentCourseFactory = createStudentCourseFactory(db);
  });

  const resetTestState = async () => {
    jest.restoreAllMocks();
    s3Service.clear();
    await truncateAllTables(baseDb, db);
  };

  beforeEach(resetTestState);
  afterEach(resetTestState);

  afterAll(async () => {
    await app.close();
  });

  describe("POST /api/scorm/course", () => {
    it("imports a multipart SCORM package into a course, package, chapter, lesson and SCO", async () => {
      const admin = await createAdmin();
      const imported = await importScormCourse(admin);

      const [course] = await db.select().from(courses).where(eq(courses.id, imported.courseId));
      const importedChapters = await db
        .select()
        .from(chapters)
        .where(eq(chapters.courseId, imported.courseId));
      const importedLessons = await db
        .select()
        .from(lessons)
        .where(eq(lessons.chapterId, importedChapters[0].id));
      const [scormPackage] = await db
        .select()
        .from(scormPackages)
        .where(eq(scormPackages.id, imported.packageId));
      const [sco] = await db.select().from(scormScos).where(eq(scormScos.id, imported.scoId));

      expect(course.chapterCount).toBe(1);
      expect(course.status).toBe("published");
      expect(importedChapters).toHaveLength(1);
      expect(importedLessons).toHaveLength(1);
      expect(importedLessons[0].type).toBe("scorm");
      expect(scormPackage.entityType).toBe(SCORM_PACKAGE_ENTITY_TYPE.COURSE);
      expect(scormPackage.entityId).toBe(imported.courseId);
      expect(scormPackage.language).toBe("en");
      expect(scormPackage.status).toBe("ready");
      expect(sco.title).toBe("Launchable SCO");
      expect(sco.href).toBe("index.html");
      expect(sco.launchPath).toContain("/index.html");
    });

    it("rejects a package without a SCORM manifest with a translation key error", async () => {
      const admin = await createAdmin();
      const category = await categoryFactory.create();

      const response = await attachScormPackage(
        request(app.getHttpServer())
          .post("/api/scorm/course")
          .set("Cookie", await cookieFor(admin, app))
          .set("x-playwright-test", "true")
          .field("title", "Invalid SCORM")
          .field("description", "Invalid package")
          .field("categoryId", category.id)
          .field("language", "en"),
        buildPackageWithoutManifest(),
      ).expect(400);

      expect(response.body.message).toBe("adminScorm.errors.manifestMissing");
    });
  });

  describe("POST /api/scorm/lesson", () => {
    it("imports a SCORM lesson attached to a chapter with package and SCO metadata", async () => {
      const admin = await createAdmin();
      const course = await courseFactory.create({ authorId: admin.id });
      const chapter = await chapterFactory.create({
        authorId: admin.id,
        courseId: course.id,
        lessonCount: 0,
      });

      const response = await attachScormPackage(
        request(app.getHttpServer())
          .post("/api/scorm/lesson")
          .set("Cookie", await cookieFor(admin, app))
          .field("chapterId", chapter.id)
          .field("title", "Imported SCORM Lesson")
          .field("language", "en"),
      ).expect(201);

      const lessonId: string = response.body.data.id;
      const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
      const [scormPackage] = await db
        .select()
        .from(scormPackages)
        .where(
          and(
            eq(scormPackages.entityType, SCORM_PACKAGE_ENTITY_TYPE.LESSON),
            eq(scormPackages.entityId, lessonId),
          ),
        );
      const [sco] = await db
        .select()
        .from(scormScos)
        .where(eq(scormScos.packageId, scormPackage.id));
      const readyScormPackage = await waitForScormPackageReady(scormPackage.id);

      expect(lesson.chapterId).toBe(chapter.id);
      expect(lesson.type).toBe("scorm");
      expect(scormPackage.language).toBe("en");
      expect(readyScormPackage.status).toBe("ready");
      expect(sco.lessonId).toBe(lessonId);
      expect(sco.resourceIdentifier).toBe("RES-1");
      expect(sco.resourceMetadataJson).toEqual(
        expect.objectContaining({
          href: "index.html",
          files: expect.arrayContaining(["index.html", "scripts/runtime.js"]),
        }),
      );
    });

    it("attaches a separate SCORM package to an existing lesson language", async () => {
      const admin = await createAdmin();
      const course = await courseFactory.create({
        authorId: admin.id,
        availableLocales: ["en", "pl"],
        thumbnailS3Key: null,
      });
      const chapter = await chapterFactory.create({
        authorId: admin.id,
        courseId: course.id,
        lessonCount: 0,
      });

      const createResponse = await attachScormPackage(
        request(app.getHttpServer())
          .post("/api/scorm/lesson")
          .set("Cookie", await cookieFor(admin, app))
          .field("chapterId", chapter.id)
          .field("title", "Imported SCORM Lesson")
          .field("language", "en"),
      ).expect(201);

      const lessonId: string = createResponse.body.data.id;

      await attachScormPackage(
        request(app.getHttpServer())
          .patch(`/api/scorm/lesson/${lessonId}/package`)
          .set("Cookie", await cookieFor(admin, app))
          .field("title", "Lekcja SCORM")
          .field("language", "pl"),
      ).expect(200);

      const packages = await db
        .select()
        .from(scormPackages)
        .where(
          and(
            eq(scormPackages.entityType, SCORM_PACKAGE_ENTITY_TYPE.LESSON),
            eq(scormPackages.entityId, lessonId),
          ),
        );

      const readyPackages = await Promise.all(
        packages.map((scormPackage) => waitForScormPackageReady(scormPackage.id)),
      );

      expect(packages).toHaveLength(2);
      expect(packages.map((scormPackage) => scormPackage.language).sort()).toEqual(["en", "pl"]);
      expect(readyPackages.every((scormPackage) => scormPackage.status === "ready")).toBe(true);

      const courseResponse = await request(app.getHttpServer())
        .get(`/api/course/beta-course-by-id?id=${course.id}&language=en`)
        .set("Cookie", await cookieFor(admin, app));

      expect(courseResponse.status).toBe(200);

      expect(courseResponse.body.data.chapters[0].lessons[0].scormPackageLanguages).toEqual([
        "en",
        "pl",
      ]);
    });
  });

  describe("SCORM runtime", () => {
    it("launches ab-initio, persists commit state, resumes, and finishes completed", async () => {
      const admin = await createAdmin();
      const student = await createStudent();
      const imported = await importScormCourse(admin);
      await enrollStudent(student.id, imported.courseId);

      const studentCookies = await cookieFor(student, app);
      const publishSpy = jest.spyOn(app.get(OutboxPublisher), "publish");
      const launchResponse = await request(app.getHttpServer())
        .get(`/api/scorm/runtime/launch?lessonId=${imported.lessonId}&language=en`)
        .set("Cookie", studentCookies)
        .expect(200);
      const launch = launchResponse.body.data;

      expect(launch.runtime["cmi.core.entry"]).toBe("ab-initio");
      expect(launch.runtime["cmi.core.lesson_status"]).toBe("not attempted");
      expect(launch.packageId).toBe(imported.packageId);
      expect(launch.scoId).toBe(imported.scoId);

      const commitBody = {
        attemptId: launch.attemptId,
        packageId: launch.packageId,
        scoId: launch.scoId,
        lessonId: launch.lessonId,
        courseId: launch.courseId,
        values: {
          "cmi.core.lesson_status": "incomplete",
          "cmi.core.lesson_location": "slide-2",
          "cmi.suspend_data": "resume-token",
          "cmi.core.score.raw": "75",
        },
        language: "en",
      };

      const commitResponse = await request(app.getHttpServer())
        .post("/api/scorm/runtime/commit")
        .set("Cookie", studentCookies)
        .send(commitBody)
        .expect(201);

      expect(commitResponse.body.data).toEqual(
        expect.objectContaining({
          committed: true,
          lessonCompleted: false,
          scormStatus: "incomplete",
        }),
      );

      const [committedState] = await db
        .select()
        .from(scormRuntimeState)
        .where(eq(scormRuntimeState.attemptId, launch.attemptId));

      expect(committedState.completionStatus).toBe("incomplete");
      expect(committedState.lessonLocation).toBe("slide-2");
      expect(committedState.suspendData).toBe("resume-token");
      expect(committedState.scoreRaw).toBe("75.0000");

      const resumeResponse = await request(app.getHttpServer())
        .get(`/api/scorm/runtime/launch?lessonId=${imported.lessonId}&language=en`)
        .set("Cookie", studentCookies)
        .expect(200);

      expect(resumeResponse.body.data.attemptId).toBe(launch.attemptId);
      expect(resumeResponse.body.data.runtime["cmi.core.entry"]).toBe("resume");
      expect(resumeResponse.body.data.runtime["cmi.core.lesson_location"]).toBe("slide-2");

      const finishResponse = await request(app.getHttpServer())
        .post("/api/scorm/runtime/finish")
        .set("Cookie", studentCookies)
        .send({
          ...commitBody,
          values: {
            "cmi.core.lesson_status": "completed",
            "cmi.core.session_time": "0000:01:05.00",
          },
        })
        .expect(201);

      const repeatedFinishResponse = await request(app.getHttpServer())
        .post("/api/scorm/runtime/finish")
        .set("Cookie", studentCookies)
        .send({
          ...commitBody,
          values: {
            "cmi.core.lesson_status": "completed",
            "cmi.core.session_time": "0000:01:05.00",
          },
        })
        .expect(201);

      expect(finishResponse.body.data).toEqual(
        expect.objectContaining({
          finished: true,
          lessonCompleted: true,
          scormStatus: "completed",
        }),
      );

      const [attempt] = await db
        .select()
        .from(scormAttempts)
        .where(eq(scormAttempts.id, launch.attemptId));
      const [finishedState] = await db
        .select()
        .from(scormRuntimeState)
        .where(eq(scormRuntimeState.attemptId, launch.attemptId));
      const [progress] = await db
        .select()
        .from(studentLessonProgress)
        .where(
          and(
            eq(studentLessonProgress.lessonId, imported.lessonId),
            eq(studentLessonProgress.studentId, student.id),
          ),
        );

      expect(attempt.completedAt).toBeTruthy();
      expect(finishedState.completionStatus).toBe("completed");
      expect(finishedState.totalTime).toBe("0000:01:05.00");
      expect(progress.completedAt).toBeTruthy();

      for (const lessonStatus of ["incomplete", "failed", "not attempted"]) {
        const lateCommit = await request(app.getHttpServer())
          .post("/api/scorm/runtime/commit")
          .set("Cookie", studentCookies)
          .send({
            ...commitBody,
            values: {
              "cmi.core.lesson_status": lessonStatus,
              "cmi.core.lesson_location": `after-${lessonStatus}`,
            },
          })
          .expect(201);

        expect(lateCommit.body.data).toEqual(
          expect.objectContaining({ lessonCompleted: true, scormStatus: "completed" }),
        );
      }

      const [stateAfterLateCommit] = await db
        .select()
        .from(scormRuntimeState)
        .where(eq(scormRuntimeState.attemptId, launch.attemptId));
      const [progressAfterLateCommit] = await db
        .select()
        .from(studentLessonProgress)
        .where(
          and(
            eq(studentLessonProgress.lessonId, imported.lessonId),
            eq(studentLessonProgress.studentId, student.id),
          ),
        );

      expect(stateAfterLateCommit.completionStatus).toBe("completed");
      expect(stateAfterLateCommit.successStatus).not.toBe(SCORM_SUCCESS_STATUS.FAILED);
      expect(stateAfterLateCommit.lessonLocation).toBe("after-not attempted");
      expect(progressAfterLateCommit.completedAt).toBeTruthy();
      expect(repeatedFinishResponse.body.data.lessonCompleted).toBe(true);
      expect(
        publishSpy.mock.calls.filter(([event]) => event instanceof UserCourseFinishedEvent),
      ).toHaveLength(1);
    });

    it("requires every SCO to be completed without a failed success status", async () => {
      const admin = await createAdmin();
      const student = await createStudent();
      const course = await courseFactory.create({ authorId: admin.id });
      const chapter = await chapterFactory.create({
        authorId: admin.id,
        courseId: course.id,
        lessonCount: 0,
      });

      const importResponse = await attachScormPackage(
        request(app.getHttpServer())
          .post("/api/scorm/lesson")
          .set("Cookie", await cookieFor(admin, app))
          .field("chapterId", chapter.id)
          .field("title", "Imported multi-SCO SCORM Lesson")
          .field("language", "en"),
        buildMultiScoScormPackage(),
      ).expect(201);

      const lessonId: string = importResponse.body.data.id;
      const [scormPackage] = await db
        .select()
        .from(scormPackages)
        .where(
          and(
            eq(scormPackages.entityType, SCORM_PACKAGE_ENTITY_TYPE.LESSON),
            eq(scormPackages.entityId, lessonId),
          ),
        );
      await waitForScormPackageReady(scormPackage.id);
      const scos = (
        await db.select().from(scormScos).where(eq(scormScos.packageId, scormPackage.id))
      ).sort((firstSco, secondSco) => firstSco.displayOrder - secondSco.displayOrder);
      const [firstSco, secondSco] = scos;

      expect(scos).toHaveLength(2);

      await enrollStudent(student.id, course.id);

      const studentCookies = await cookieFor(student, app);
      const firstLaunchResponse = await request(app.getHttpServer())
        .get(`/api/scorm/runtime/launch?lessonId=${lessonId}&language=en`)
        .set("Cookie", studentCookies)
        .expect(200);
      const firstLaunch = firstLaunchResponse.body.data;

      expect(firstLaunch.scoId).toBe(firstSco.id);
      expect(firstLaunch.navigation).toEqual({
        previousScoId: null,
        nextScoId: secondSco.id,
      });

      const firstFinishResponse = await request(app.getHttpServer())
        .post("/api/scorm/runtime/finish")
        .set("Cookie", studentCookies)
        .send({
          attemptId: firstLaunch.attemptId,
          packageId: firstLaunch.packageId,
          scoId: firstLaunch.scoId,
          lessonId: firstLaunch.lessonId,
          courseId: firstLaunch.courseId,
          values: {
            "cmi.core.lesson_status": "failed",
            "cmi.core.lesson_location": "quiz-finished",
            "cmi.suspend_data": "selected-answer-token",
          },
          language: "en",
        })
        .expect(201);

      expect(firstFinishResponse.body.data).toEqual(
        expect.objectContaining({
          finished: true,
          lessonCompleted: false,
          scormStatus: "failed",
        }),
      );

      const [firstRuntimeState] = await db
        .select()
        .from(scormRuntimeState)
        .where(eq(scormRuntimeState.attemptId, firstLaunch.attemptId));

      expect(firstRuntimeState.completionStatus).toBe(SCORM_COMPLETION_STATUS.COMPLETED);
      expect(firstRuntimeState.successStatus).toBe(SCORM_SUCCESS_STATUS.FAILED);
      expect(firstRuntimeState.suspendData).toBe("selected-answer-token");

      const secondLaunchResponse = await request(app.getHttpServer())
        .get(`/api/scorm/runtime/launch?lessonId=${lessonId}&scoId=${secondSco.id}&language=en`)
        .set("Cookie", studentCookies)
        .expect(200);
      const secondLaunch = secondLaunchResponse.body.data;

      expect(secondLaunch.scoId).toBe(secondSco.id);
      expect(secondLaunch.navigation).toEqual({
        previousScoId: firstSco.id,
        nextScoId: null,
      });

      await request(app.getHttpServer())
        .post("/api/scorm/runtime/commit")
        .set("Cookie", studentCookies)
        .send({
          attemptId: secondLaunch.attemptId,
          packageId: secondLaunch.packageId,
          scoId: secondLaunch.scoId,
          lessonId: secondLaunch.lessonId,
          courseId: secondLaunch.courseId,
          values: { "cmi.core.lesson_status": "not attempted" },
          language: "en",
        })
        .expect(201);

      const [progressAfterSecondLaunch] = await db
        .select()
        .from(studentLessonProgress)
        .where(
          and(
            eq(studentLessonProgress.lessonId, lessonId),
            eq(studentLessonProgress.studentId, student.id),
          ),
        );

      expect(progressAfterSecondLaunch.completedAt).toBeNull();

      const secondFinishResponse = await request(app.getHttpServer())
        .post("/api/scorm/runtime/finish")
        .set("Cookie", studentCookies)
        .send({
          attemptId: secondLaunch.attemptId,
          packageId: secondLaunch.packageId,
          scoId: secondLaunch.scoId,
          lessonId: secondLaunch.lessonId,
          courseId: secondLaunch.courseId,
          values: {
            "cmi.core.lesson_status": "completed",
          },
          language: "en",
        })
        .expect(201);

      expect(secondFinishResponse.body.data).toEqual(
        expect.objectContaining({
          finished: true,
          lessonCompleted: false,
          scormStatus: "completed",
        }),
      );

      const resumedFirstScoResponse = await request(app.getHttpServer())
        .get(`/api/scorm/runtime/launch?lessonId=${lessonId}&scoId=${firstSco.id}&language=en`)
        .set("Cookie", studentCookies)
        .expect(200);

      expect(resumedFirstScoResponse.body.data.runtime["cmi.core.entry"]).toBe("resume");
      expect(resumedFirstScoResponse.body.data.runtime["cmi.core.lesson_location"]).toBe(
        "quiz-finished",
      );
      expect(resumedFirstScoResponse.body.data.runtime["cmi.suspend_data"]).toBe(
        "selected-answer-token",
      );

      const [progressAfterFailedSco] = await db
        .select()
        .from(studentLessonProgress)
        .where(
          and(
            eq(studentLessonProgress.lessonId, lessonId),
            eq(studentLessonProgress.studentId, student.id),
          ),
        );

      expect(progressAfterFailedSco.completedAt).toBeNull();

      const firstPassedResponse = await request(app.getHttpServer())
        .post("/api/scorm/runtime/finish")
        .set("Cookie", studentCookies)
        .send({
          attemptId: resumedFirstScoResponse.body.data.attemptId,
          packageId: resumedFirstScoResponse.body.data.packageId,
          scoId: resumedFirstScoResponse.body.data.scoId,
          lessonId: resumedFirstScoResponse.body.data.lessonId,
          courseId: resumedFirstScoResponse.body.data.courseId,
          values: {
            "cmi.core.lesson_status": "passed",
          },
          language: "en",
        })
        .expect(201);

      expect(firstPassedResponse.body.data).toEqual(
        expect.objectContaining({
          finished: true,
          lessonCompleted: true,
          scormStatus: "passed",
        }),
      );

      const [progressAfterPassedRetake] = await db
        .select()
        .from(studentLessonProgress)
        .where(
          and(
            eq(studentLessonProgress.lessonId, lessonId),
            eq(studentLessonProgress.studentId, student.id),
          ),
        );

      expect(progressAfterPassedRetake.completedAt).toBeTruthy();

      const lateCompletedCommit = await request(app.getHttpServer())
        .post("/api/scorm/runtime/commit")
        .set("Cookie", studentCookies)
        .send({
          attemptId: resumedFirstScoResponse.body.data.attemptId,
          packageId: resumedFirstScoResponse.body.data.packageId,
          scoId: resumedFirstScoResponse.body.data.scoId,
          lessonId: resumedFirstScoResponse.body.data.lessonId,
          courseId: resumedFirstScoResponse.body.data.courseId,
          values: { "cmi.core.lesson_status": "completed" },
          language: "en",
        })
        .expect(201);

      expect(lateCompletedCommit.body.data).toEqual(
        expect.objectContaining({ lessonCompleted: true, scormStatus: "passed" }),
      );

      const firstRetakeResponse = await request(app.getHttpServer())
        .post("/api/scorm/runtime/commit")
        .set("Cookie", studentCookies)
        .send({
          attemptId: resumedFirstScoResponse.body.data.attemptId,
          packageId: resumedFirstScoResponse.body.data.packageId,
          scoId: resumedFirstScoResponse.body.data.scoId,
          lessonId: resumedFirstScoResponse.body.data.lessonId,
          courseId: resumedFirstScoResponse.body.data.courseId,
          values: {
            "cmi.core.lesson_status": "not attempted",
            "cmi.core.score.raw": "",
            "cmi.core.score.min": "",
            "cmi.core.score.max": "",
          },
          language: "en",
        })
        .expect(201);

      expect(firstRetakeResponse.body.data).toEqual(
        expect.objectContaining({
          committed: true,
          lessonCompleted: false,
          scormStatus: "not attempted",
        }),
      );

      const [progressAfterRetake] = await db
        .select()
        .from(studentLessonProgress)
        .where(
          and(
            eq(studentLessonProgress.lessonId, lessonId),
            eq(studentLessonProgress.studentId, student.id),
          ),
        );
      const [chapterProgressAfterRetake] = await db
        .select()
        .from(studentChapterProgress)
        .where(
          and(
            eq(studentChapterProgress.chapterId, chapter.id),
            eq(studentChapterProgress.studentId, student.id),
          ),
        );
      const [courseProgressAfterRetake] = await db
        .select()
        .from(studentCourses)
        .where(
          and(eq(studentCourses.courseId, course.id), eq(studentCourses.studentId, student.id)),
        );

      expect(progressAfterRetake.completedAt).toBeNull();
      expect(progressAfterRetake.isStarted).toBe(false);
      expect(chapterProgressAfterRetake.completedAt).toBeNull();
      expect(courseProgressAfterRetake.completedAt).toBeNull();
    });

    describe("commit validation", () => {
      const launchAsEnrolledStudent = async () => {
        const admin = await createAdmin();
        const student = await createStudent();
        const imported = await importScormCourse(admin);
        await enrollStudent(student.id, imported.courseId);
        const cookies = await cookieFor(student, app);
        const launchResponse = await request(app.getHttpServer())
          .get(`/api/scorm/runtime/launch?lessonId=${imported.lessonId}&language=en`)
          .set("Cookie", cookies)
          .expect(200);
        const launch = launchResponse.body.data;

        return {
          imported,
          cookies,
          commit: (values: Record<string, string>, commitCookies = cookies) =>
            request(app.getHttpServer())
              .post("/api/scorm/runtime/commit")
              .set("Cookie", commitCookies)
              .send({
                attemptId: launch.attemptId,
                packageId: launch.packageId,
                scoId: launch.scoId,
                lessonId: launch.lessonId,
                courseId: launch.courseId,
                values,
                language: "en",
              }),
          findRuntimeState: async () => {
            const [state] = await db
              .select()
              .from(scormRuntimeState)
              .where(eq(scormRuntimeState.attemptId, launch.attemptId));
            return state;
          },
        };
      };

      it.each(INVALID_RUNTIME_COMMITS)(
        "rejects $reason without storing state",
        async ({ values }) => {
          const { commit, findRuntimeState } = await launchAsEnrolledStudent();

          const response = await commit(values).expect(400);

          expect(response.body.message).toBe("adminScorm.errors.runtime.invalidCmiValue");
          expect((await findRuntimeState()).rawCmiJson).toEqual({});
        },
      );

      it("accepts values at the maximum length and interaction keys", async () => {
        const { commit, findRuntimeState } = await launchAsEnrolledStudent();

        await commit(MAXIMUM_LENGTH_RUNTIME_COMMIT).expect(201);

        const state = await findRuntimeState();
        expect(state.lessonLocation).toHaveLength(
          SCORM_1_2_VALUE_LIMITS.LESSON_LOCATION_MAX_LENGTH,
        );
        expect(state.suspendData).toHaveLength(SCORM_1_2_VALUE_LIMITS.SUSPEND_DATA_MAX_LENGTH);
        expect(state.rawCmiJson).toEqual(
          expect.objectContaining({
            "cmi.interactions.0.id": "question-1",
            "cmi.objectives.2.status": "passed",
          }),
        );
      });

      it("stores scores only when they are numeric", async () => {
        const { commit, findRuntimeState } = await launchAsEnrolledStudent();

        await commit({
          "cmi.core.score.raw": " 42.5 ",
          "cmi.core.score.min": "zero",
          "cmi.core.score.max": "",
          "cmi.core.lesson_status": "browsed",
        }).expect(201);

        const state = await findRuntimeState();
        expect(state.scoreRaw).toBe("42.5000");
        expect(state.scoreMin).toBeNull();
        expect(state.scoreMax).toBeNull();
        expect(state.completionStatus).toBe(SCORM_COMPLETION_STATUS.UNKNOWN);
        expect(state.successStatus).toBe(SCORM_SUCCESS_STATUS.UNKNOWN);
      });

      it("rejects commits to another learner's attempt as stale state", async () => {
        const { commit, imported, findRuntimeState } = await launchAsEnrolledStudent();
        const otherStudent = await createStudent();
        await enrollStudent(otherStudent.id, imported.courseId);

        const response = await commit(
          { "cmi.core.lesson_status": "completed" },
          await cookieFor(otherStudent, app),
        ).expect(409);

        expect(response.body.message).toBe("courseRepetition.errors.staleState");
        expect((await findRuntimeState()).rawCmiJson).toEqual({});
      });
    });

    it("rejects launching an unknown lesson as stale state", async () => {
      const admin = await createAdmin();

      const response = await request(app.getHttpServer())
        .get(`/api/scorm/runtime/launch?lessonId=${randomUUID()}&language=en`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(409);

      expect(response.body.message).toBe("courseRepetition.errors.staleState");
    });
  });

  describe("isolated SCORM content", () => {
    it("returns not found for a file missing from the extracted package", async () => {
      const admin = await createAdmin();
      const imported = await importScormCourse(admin);
      const launched = await request(app.getHttpServer())
        .get(`/api/scorm/runtime/launch?lessonId=${imported.lessonId}&language=en`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);
      const url = new URL(launched.body.data.launchUrl);
      const prefix = url.pathname.replace(/\/player$/, "");

      await request(app.getHttpServer())
        .get(`${prefix}/assets/missing.js`)
        .set("Host", url.host)
        .expect(404);
    });

    it("serves scoped assets without application cookies and blocks the application route", async () => {
      const admin = await createAdmin();
      const student = await createStudent();
      const otherStudent = await createStudent();
      const imported = await importScormCourse(admin);
      await enrollStudent(student.id, imported.courseId);
      const cookies = await cookieFor(student, app);
      const launched = await request(app.getHttpServer())
        .get(`/api/scorm/runtime/launch?lessonId=${imported.lessonId}&language=en`)
        .set("Cookie", cookies)
        .expect(200);
      const url = new URL(launched.body.data.launchUrl);
      expect(url.origin).toBe("https://scorm.lms.localhost");
      const prefix = url.pathname.replace(/\/player$/, "");
      const token = prefix.split("/")[4];
      const player = await request(app.getHttpServer())
        .get(url.pathname)
        .set("Host", url.host)
        .expect(200);
      expect(player.headers["cache-control"]).toBe("private, no-store");
      expect(player.headers["content-security-policy"]).toContain(
        "sandbox allow-scripts allow-same-origin allow-forms allow-modals",
      );
      expect(player.headers["set-cookie"]).toBeUndefined();
      const asset = await request(app.getHttpServer())
        .get(`${prefix}/assets/scripts/runtime.js`)
        .set("Host", url.host)
        .expect(200);
      expect(asset.text).toContain("window.__SCORM_FIXTURE__ = true");
      const bootstrap = await request(app.getHttpServer())
        .get(`${prefix}/bootstrap.js`)
        .set("Host", url.host)
        .expect(200);
      expect(bootstrap.text).toContain("https://tenant.local");
      await request(app.getHttpServer())
        .get(`${prefix}/runtime.js`)
        .set("Host", url.host)
        .expect(200);
      await request(app.getHttpServer()).get(url.pathname).set("Cookie", cookies).expect(404);
      await request(app.getHttpServer())
        .get(`/api/scorm/content/${imported.packageId}/index.html`)
        .set("Cookie", cookies)
        .expect(404);
      await request(app.getHttpServer())
        .get(`/api/scorm/delivery/${"0".repeat(64)}/player`)
        .set("Host", url.host)
        .expect(401);
      await request(app.getHttpServer())
        .post("/api/scorm/runtime/content/renew")
        .set("Cookie", await cookieFor(otherStudent, app))
        .send({ token })
        .expect(403);
      await request(app.getHttpServer())
        .post("/api/scorm/runtime/content/renew")
        .set("Cookie", cookies)
        .send({ token })
        .expect(201);
      await request(app.getHttpServer())
        .post("/api/scorm/runtime/content/renew")
        .set("Host", url.host)
        .set("Cookie", cookies)
        .send({ token })
        .expect(404);
      await request(app.getHttpServer())
        .post("/api/scorm/runtime/content/renew")
        .set("Origin", url.origin)
        .set("Cookie", cookies)
        .send({ token })
        .expect(403);

      await db
        .delete(studentCourses)
        .where(
          and(
            eq(studentCourses.studentId, student.id),
            eq(studentCourses.courseId, imported.courseId),
          ),
        );
      await request(app.getHttpServer())
        .get(`${prefix}/assets/index.html`)
        .set("Host", url.host)
        .expect(403);
    });

    it("denies launch for an unenrolled learner", async () => {
      const admin = await createAdmin();
      const student = await createStudent();
      const imported = await importScormCourse(admin);
      await request(app.getHttpServer())
        .get(`/api/scorm/runtime/launch?lessonId=${imported.lessonId}&language=en`)
        .set("Cookie", await cookieFor(student, app))
        .expect(403);
    });

    it("launches a preview for a course editor without recording an attempt or progress", async () => {
      const admin = await createAdmin();
      const imported = await importScormCourse(admin);

      const preview = await request(app.getHttpServer())
        .get(`/api/scorm/runtime/preview?lessonId=${imported.lessonId}&language=en`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);

      expect(preview.body.data).not.toHaveProperty("attemptId");
      expect(preview.body.data).toMatchObject({
        packageId: imported.packageId,
        scoId: imported.scoId,
        lessonId: imported.lessonId,
        runtime: { "cmi.core.lesson_status": "not attempted", "cmi.core.entry": "ab-initio" },
      });

      const url = new URL(preview.body.data.launchUrl);
      const prefix = url.pathname.replace(/\/player$/, "");
      await request(app.getHttpServer()).get(url.pathname).set("Host", url.host).expect(200);
      await request(app.getHttpServer())
        .get(`${prefix}/assets/scripts/runtime.js`)
        .set("Host", url.host)
        .expect(200);

      expect(await db.select().from(scormAttempts)).toHaveLength(0);
      expect(
        await db
          .select()
          .from(studentLessonProgress)
          .where(eq(studentLessonProgress.lessonId, imported.lessonId)),
      ).toHaveLength(0);
    });

    it("lets public course preview users play a free course and stops serving it once disabled", async () => {
      const admin = await createAdmin();
      const student = await createStudent();
      const imported = await importScormCourse(admin);
      const cookies = await cookieFor(student, app);
      const setPublicCoursePreview = (enabled: boolean) =>
        db
          .update(settings)
          .set({
            settings: setJsonbField(settings.settings, "publicCoursePreviewEnabled", enabled),
          })
          .where(isNull(settings.userId));

      await request(app.getHttpServer())
        .get(`/api/scorm/runtime/preview?lessonId=${imported.lessonId}&language=en`)
        .set("Cookie", cookies)
        .expect(403);

      await setPublicCoursePreview(true);
      const preview = await request(app.getHttpServer())
        .get(`/api/scorm/runtime/preview?lessonId=${imported.lessonId}&language=en`)
        .set("Cookie", cookies)
        .expect(200);
      const url = new URL(preview.body.data.launchUrl);
      const prefix = url.pathname.replace(/\/player$/, "");
      await request(app.getHttpServer())
        .get(`${prefix}/assets/index.html`)
        .set("Host", url.host)
        .expect(200);

      await setPublicCoursePreview(false);
      await request(app.getHttpServer())
        .get(`${prefix}/assets/index.html`)
        .set("Host", url.host)
        .expect(403);
    });

    it("serves existing SCORM HTML through delivery when storage has a generic MIME type", async () => {
      const admin = await createAdmin();
      const imported = await importScormCourse(admin);
      const [pkg] = await db
        .select()
        .from(scormPackages)
        .where(eq(scormPackages.id, imported.packageId));
      if (!pkg) throw new Error("Imported SCORM package was not persisted");

      s3Service.setContentType(
        `${pkg.extractedFilesReference}/index.html`,
        "application/octet-stream",
      );

      const launched = await request(app.getHttpServer())
        .get(`/api/scorm/runtime/launch?lessonId=${imported.lessonId}&language=en`)
        .set("Cookie", await cookieFor(admin, app))
        .expect(200);
      const url = new URL(launched.body.data.launchUrl);
      const prefix = url.pathname.replace(/\/player$/, "");

      const response = await request(app.getHttpServer())
        .get(`${prefix}/assets/index.html`)
        .set("Host", url.host)
        .expect(200);

      expect(response.headers["content-type"]).toContain("text/html");
      expect(response.text).toContain("SCORM index");
    });
  });
});
