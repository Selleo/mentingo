import { Readable } from "node:stream";

import { COURSE_ORIGIN_TYPES, COURSE_STATUSES, SCORM_PACKAGE_ENTITY_TYPE } from "@repo/shared";
import { asc, eq, inArray } from "drizzle-orm";
import { match } from "ts-pattern";

import { BunnyStreamService } from "src/bunny/bunnyStream.service";
import { COURSE_TRANSFER_KINDS } from "src/course-transfer/course-transfer.constants";
import { MasterCourseService } from "src/courses/master-course/master-course.service";
import { S3Service } from "src/s3/s3.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import {
  assessmentQuestionChoiceOptions,
  assessmentQuestions,
  assessments,
  chapters,
  courses,
  lessons,
  scormPackages,
  scormScos,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createCategoryFactory } from "../../../test/factory/category.factory";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createLessonFactory } from "../../../test/factory/lesson.factory";
import {
  createOpenTextQuestionFactory,
  createQuizAssessmentFactory,
} from "../../../test/factory/quiz-assessment.factory";
import { createScormPackageFactory } from "../../../test/factory/scorm-package.factory";
import { createScormScoFactory } from "../../../test/factory/scorm-sco.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import {
  COURSE_SHARING_TABLES,
  createCourseTransferDriver,
  createGlobalSettingsForTenants,
  exportCourseToTenant,
  findCourseExport,
  prepareSharingTenants,
  signInAsTenantAdmin,
} from "../../../test/helpers/course-sharing";
import { truncateTables } from "../../../test/helpers/test-helpers";
import { waitForOutbox } from "../../../test/helpers/wait-for-outbox";

import {
  REMOVED_SOURCE_ENTITIES,
  REMOVED_SOURCE_ENTITY_CASES,
  SOURCE_CHAPTERS,
  SOURCE_CHOICE_QUESTION,
  SOURCE_LESSONS,
  SOURCE_OPEN_TEXT_QUESTION,
  SOURCE_SCORM_SCOS,
} from "./course-transfer-course-graph.scenarios";

import type { RemovedSourceEntity } from "./course-transfer-course-graph.scenarios";
import type { UserWithCredentials } from "../../../test/factory/user.factory";
import type {
  RunAsTenant,
  SharingTenant,
  TenantHttpClient,
} from "../../../test/helpers/course-sharing";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";

const COURSE_GRAPH_TABLES: Parameters<typeof truncateTables>[1] = [
  ...COURSE_SHARING_TABLES,
  "scorm_scos",
  "scorm_packages",
];

const s3ServiceMock = {
  copyFile: jest.fn(),
  deleteFile: jest.fn(),
  getFileContentType: jest.fn(),
  getFileExists: jest.fn(),
  getFileStream: jest.fn(),
  getSignedUrl: jest.fn(),
  isConfigured: jest.fn(),
  listFileKeysByPrefix: jest.fn(),
  uploadStreamMultipart: jest.fn(),
};

const bunnyStreamServiceMock = {
  getMediaConfigurationSignature: jest.fn(),
  getUrl: jest.fn(),
  isConfigured: jest.fn(),
};

type SourceCourseGraph = {
  courseId: UUIDType;
  practiceChapterId: UUIDType;
  openTextQuestionId: UUIDType;
  exerciseScoId: UUIDType;
};

describe("Course transfer course graph (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runAsTenant: RunAsTenant;
  let source: SharingTenant;
  let target: SharingTenant;
  let sourceAdmin: UserWithCredentials;
  let sourceHttp: TenantHttpClient;
  let transferDriver: ReturnType<typeof createCourseTransferDriver>;

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      customProviders: [
        { provide: S3Service, useValue: s3ServiceMock },
        { provide: BunnyStreamService, useValue: bunnyStreamServiceMock },
        {
          provide: "CACHE_MANAGER",
          useValue: { get: jest.fn().mockResolvedValue(""), set: jest.fn() },
        },
      ],
    });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runAsTenant = e2e.runAsTenant;
    ({ source, target } = await prepareSharingTenants(dbAdmin, e2e.defaultTenantId));
    transferDriver = createCourseTransferDriver(app, dbAdmin);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, COURSE_GRAPH_TABLES);
    restoreProviderDoubles();

    await createGlobalSettingsForTenants(db, runAsTenant, [source, target]);
    ({ admin: sourceAdmin, http: sourceHttp } = await signInAsTenantAdmin({
      app,
      db,
      runAsTenant,
      tenant: source,
    }));
    await signInAsTenantAdmin({ app, db, runAsTenant, tenant: target });
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, COURSE_GRAPH_TABLES);
  });

  const restoreProviderDoubles = () => {
    Object.values(s3ServiceMock).forEach((mock) => mock.mockReset());
    Object.values(bunnyStreamServiceMock).forEach((mock) => mock.mockReset());

    s3ServiceMock.isConfigured.mockReturnValue(true);
    s3ServiceMock.copyFile.mockResolvedValue(undefined);
    s3ServiceMock.getFileExists.mockImplementation(
      async (key: string) => !key.includes("/master-course/"),
    );
    s3ServiceMock.getFileStream.mockImplementation(async () => ({
      stream: Readable.from(Buffer.from("bytes")),
      contentType: "application/octet-stream",
    }));
    s3ServiceMock.getSignedUrl.mockImplementation(
      async (key: string) => `https://storage.example.com/${key}`,
    );
    s3ServiceMock.listFileKeysByPrefix.mockImplementation(async (prefix: string) => [
      `${prefix}/index.html`,
    ]);
    bunnyStreamServiceMock.isConfigured.mockResolvedValue(false);
    bunnyStreamServiceMock.getMediaConfigurationSignature.mockResolvedValue("");
  };

  /**
   * Seeds a published course with two chapters: a content lesson and a quiz with a choice and an
   * open-text question, then a SCORM lesson whose package has two SCOs.
   */
  const arrangeSourceCourseGraph = (): Promise<SourceCourseGraph> =>
    runAsTenant(source.id, async () => {
      const courseAuthor = await createUserFactory(db).create({ tenantId: source.id });
      const category = await createCategoryFactory(db).create();
      const course = await createCourseFactory(db).create({
        status: COURSE_STATUSES.PUBLISHED,
        authorId: courseAuthor.id,
        categoryId: category.id,
        thumbnailS3Key: null,
        priceInCents: 4900,
        chapterCount: 2,
      });

      const basicsChapter = await createChapterFactory(db).create({
        ...SOURCE_CHAPTERS.BASICS,
        courseId: course.id,
        authorId: courseAuthor.id,
        lessonCount: 2,
      });
      await createLessonFactory(db).create({
        ...SOURCE_LESSONS.WELCOME,
        chapterId: basicsChapter.id,
      });
      const quizLesson = await createLessonFactory(db).create({
        ...SOURCE_LESSONS.CHECK_IN_QUIZ,
        chapterId: basicsChapter.id,
      });
      const { assessment } = await createQuizAssessmentFactory(db).create({
        lessonId: quizLesson.id,
        choiceQuestion: SOURCE_CHOICE_QUESTION,
      });
      const openTextQuestion = await createOpenTextQuestionFactory(db).create({
        ...SOURCE_OPEN_TEXT_QUESTION,
        assessmentId: assessment.id,
      });

      const practiceChapter = await createChapterFactory(db).create({
        ...SOURCE_CHAPTERS.PRACTICE,
        courseId: course.id,
        authorId: courseAuthor.id,
        lessonCount: 1,
      });
      const scormLesson = await createLessonFactory(db).create({
        ...SOURCE_LESSONS.INTERACTIVE_MODULE,
        chapterId: practiceChapter.id,
      });
      const scormPackage = await createScormPackageFactory(db).create({
        entityType: SCORM_PACKAGE_ENTITY_TYPE.LESSON,
        entityId: scormLesson.id,
      });
      const [, exerciseSco] = await Promise.all(
        SOURCE_SCORM_SCOS.map((sco) =>
          createScormScoFactory(db).create({
            ...sco,
            packageId: scormPackage.id,
            lessonId: scormLesson.id,
            launchPath: `${scormPackage.extractedFilesReference}/${sco.identifier}/index.html`,
          }),
        ),
      );

      return {
        courseId: course.id,
        practiceChapterId: practiceChapter.id,
        openTextQuestionId: openTextQuestion.id,
        exerciseScoId: exerciseSco.id,
      };
    });

  const addBonusChapterToSource = (courseId: UUIDType) =>
    runAsTenant(source.id, async () => {
      const bonusChapter = await createChapterFactory(db).create({
        ...SOURCE_CHAPTERS.ADDED_AFTER_SHARING,
        courseId,
        authorId: sourceAdmin.id,
        lessonCount: 1,
      });
      await createLessonFactory(db).create({
        ...SOURCE_LESSONS.BONUS_READING,
        chapterId: bonusChapter.id,
      });
    });

  const removeFromSource = (removedEntity: RemovedSourceEntity, sourceGraph: SourceCourseGraph) =>
    runAsTenant(source.id, () =>
      match(removedEntity)
        .with(REMOVED_SOURCE_ENTITIES.CHAPTER, () =>
          db.delete(chapters).where(eq(chapters.id, sourceGraph.practiceChapterId)),
        )
        .with(REMOVED_SOURCE_ENTITIES.QUESTION, () =>
          db
            .delete(assessmentQuestions)
            .where(eq(assessmentQuestions.id, sourceGraph.openTextQuestionId)),
        )
        .with(REMOVED_SOURCE_ENTITIES.SCORM_SCO, () =>
          db.delete(scormScos).where(eq(scormScos.id, sourceGraph.exerciseScoId)),
        )
        .exhaustive(),
    );

  /** Reads a course's chapters, lessons, quiz questions and SCORM content in display order. */
  const readCourseGraph = (tenantId: UUIDType, courseId: UUIDType) =>
    runAsTenant(tenantId, async () => {
      const chapterRows = await db
        .select({ id: chapters.id, title: chapters.title, displayOrder: chapters.displayOrder })
        .from(chapters)
        .where(eq(chapters.courseId, courseId))
        .orderBy(asc(chapters.displayOrder));

      const lessonRows = await db
        .select({
          id: lessons.id,
          chapterId: lessons.chapterId,
          title: lessons.title,
          type: lessons.type,
          displayOrder: lessons.displayOrder,
        })
        .from(lessons)
        .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
        .where(eq(chapters.courseId, courseId))
        .orderBy(asc(chapters.displayOrder), asc(lessons.displayOrder));
      const lessonIds = lessonRows.map((lesson) => lesson.id);

      const questionRows = await db
        .select({
          id: assessmentQuestions.id,
          title: assessmentQuestions.title,
          questionType: assessmentQuestions.questionType,
          displayOrder: assessmentQuestions.displayOrder,
        })
        .from(assessmentQuestions)
        .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
        .innerJoin(lessons, eq(lessons.id, assessments.lessonId))
        .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
        .where(eq(chapters.courseId, courseId))
        .orderBy(asc(assessmentQuestions.displayOrder));
      const questionIds = questionRows.map((question) => question.id);

      const optionRows = questionIds.length
        ? await db
            .select({
              id: assessmentQuestionChoiceOptions.id,
              questionId: assessmentQuestionChoiceOptions.questionId,
              label: assessmentQuestionChoiceOptions.label,
              isCorrect: assessmentQuestionChoiceOptions.isCorrect,
              displayOrder: assessmentQuestionChoiceOptions.displayOrder,
            })
            .from(assessmentQuestionChoiceOptions)
            .where(inArray(assessmentQuestionChoiceOptions.questionId, questionIds))
            .orderBy(asc(assessmentQuestionChoiceOptions.displayOrder))
        : [];

      const packageRows = lessonIds.length
        ? await db
            .select({
              id: scormPackages.id,
              entityId: scormPackages.entityId,
              extractedFilesReference: scormPackages.extractedFilesReference,
              manifestEntryPoint: scormPackages.manifestEntryPoint,
            })
            .from(scormPackages)
            .where(inArray(scormPackages.entityId, lessonIds))
        : [];

      const scoRows = lessonIds.length
        ? await db
            .select({
              identifier: scormScos.identifier,
              title: scormScos.title,
              displayOrder: scormScos.displayOrder,
              packageId: scormScos.packageId,
              lessonId: scormScos.lessonId,
              launchPath: scormScos.launchPath,
            })
            .from(scormScos)
            .where(inArray(scormScos.lessonId, lessonIds))
            .orderBy(asc(scormScos.displayOrder))
        : [];

      return {
        ids: {
          chapterIds: chapterRows.map((chapter) => chapter.id),
          lessonIds,
          questionIds,
          optionIds: optionRows.map((option) => option.id),
          scormPackageIds: packageRows.map((scormPackage) => scormPackage.id),
        },
        outline: {
          chapters: chapterRows.map((chapter) => ({
            title: chapter.title,
            displayOrder: chapter.displayOrder,
            lessons: lessonRows
              .filter((lesson) => lesson.chapterId === chapter.id)
              .map(({ title, type, displayOrder }) => ({ title, type, displayOrder })),
          })),
          questions: questionRows.map((question) => ({
            title: question.title,
            questionType: question.questionType,
            displayOrder: question.displayOrder,
            options: optionRows
              .filter((option) => option.questionId === question.id)
              .map(({ label, isCorrect, displayOrder }) => ({ label, isCorrect, displayOrder })),
          })),
          scormScos: scoRows.map(({ identifier, title, displayOrder }) => ({
            identifier,
            title,
            displayOrder,
          })),
        },
        scormPackages: packageRows,
        scormScos: scoRows,
      };
    });

  type CourseGraph = Awaited<ReturnType<typeof readCourseGraph>>;

  const readCourse = (tenantId: UUIDType, courseId: UUIDType) =>
    runAsTenant(tenantId, async () => {
      const [course] = await db
        .select({
          status: courses.status,
          authorId: courses.authorId,
          priceInCents: courses.priceInCents,
          originType: courses.originType,
          chapterCount: courses.chapterCount,
        })
        .from(courses)
        .where(eq(courses.id, courseId));

      return course;
    });

  const findScormLessonId = (graph: CourseGraph) => {
    const scormPackage = graph.scormPackages[0];
    if (!scormPackage) throw new Error("Course has no SCORM package");

    return scormPackage.entityId;
  };

  /** Checks that the copied SCORM package and its SCOs point at their own storage and lesson. */
  const expectScormCopiedIntoOwnStorage = (sourceGraph: CourseGraph, copyGraph: CourseGraph) => {
    const [sourcePackage] = sourceGraph.scormPackages;
    const [copiedPackage] = copyGraph.scormPackages;
    const copiedLessonId = findScormLessonId(copyGraph);

    expect(copiedPackage.extractedFilesReference).not.toBe(sourcePackage.extractedFilesReference);
    expect(copyGraph.ids.lessonIds).toContain(copiedLessonId);
    expect(copiedPackage.manifestEntryPoint).toBe(
      sourcePackage.manifestEntryPoint.replace(
        sourcePackage.extractedFilesReference,
        copiedPackage.extractedFilesReference,
      ),
    );
    expect(copyGraph.scormScos).toEqual(
      sourceGraph.scormScos.map((sourceSco) =>
        expect.objectContaining({
          identifier: sourceSco.identifier,
          packageId: copiedPackage.id,
          lessonId: copiedLessonId,
          launchPath: sourceSco.launchPath.replace(
            sourcePackage.extractedFilesReference,
            copiedPackage.extractedFilesReference,
          ),
        }),
      ),
    );
  };

  const expectNoSharedIds = (sourceGraph: CourseGraph, copyGraph: CourseGraph) => {
    const sourceIds = new Set(Object.values(sourceGraph.ids).flat());
    const reusedIds = Object.values(copyGraph.ids)
      .flat()
      .filter((copiedId) => sourceIds.has(copiedId));

    expect(reusedIds).toEqual([]);
  };

  describe("duplicating a course", () => {
    const duplicateCourse = async (courseId: UUIDType) => {
      const response = await sourceHttp.post(`/api/course/${courseId}/duplicate`).expect(201);
      const { courseId: duplicatedCourseId, jobId } = response.body.data as {
        courseId: UUIDType;
        jobId: string;
      };

      const job = await waitForOutbox(
        app,
        async () => {
          const jobResponse = await sourceHttp
            .get(`/api/course/duplication-jobs/${jobId}`)
            .expect(200);
          return jobResponse.body.data as { state: string; failedReason: string | null };
        },
        (status) => status.state === "completed" || status.state === "failed",
      );
      expect(job).toMatchObject({ state: "completed", failedReason: null });

      return duplicatedCourseId;
    };

    it("copies every chapter, lesson, quiz question and SCORM module under new IDs", async () => {
      const { courseId } = await arrangeSourceCourseGraph();

      const duplicatedCourseId = await duplicateCourse(courseId);

      const sourceGraph = await readCourseGraph(source.id, courseId);
      const duplicatedGraph = await readCourseGraph(source.id, duplicatedCourseId);
      expect(duplicatedGraph.outline).toEqual(sourceGraph.outline);
      expectNoSharedIds(sourceGraph, duplicatedGraph);
    });

    it("gives the copied SCORM module its own storage, lesson and SCOs", async () => {
      const { courseId } = await arrangeSourceCourseGraph();

      const duplicatedCourseId = await duplicateCourse(courseId);

      expectScormCopiedIntoOwnStorage(
        await readCourseGraph(source.id, courseId),
        await readCourseGraph(source.id, duplicatedCourseId),
      );
    });

    it("makes the copy a free draft owned by the duplicating admin and leaves the source as it was", async () => {
      const { courseId } = await arrangeSourceCourseGraph();
      const sourceCourseBefore = await readCourse(source.id, courseId);

      const duplicatedCourseId = await duplicateCourse(courseId);

      expect(await readCourse(source.id, duplicatedCourseId)).toEqual({
        status: COURSE_STATUSES.DRAFT,
        authorId: sourceAdmin.id,
        priceInCents: 0,
        originType: COURSE_ORIGIN_TYPES.REGULAR,
        chapterCount: 2,
      });
      expect(await readCourse(source.id, courseId)).toEqual(sourceCourseBefore);
    });
  });

  describe("sharing a course with another tenant", () => {
    const shareCourse = async (courseId: UUIDType) => {
      const { targetCourseId } = await exportCourseToTenant(app, sourceHttp, courseId, target);
      if (!targetCourseId) throw new Error("Course was not shared");

      return targetCourseId;
    };

    const syncSharedCourse = async (courseId: UUIDType) => {
      await runAsTenant(source.id, () =>
        app.get(MasterCourseService).queueSyncForSourceCourse(courseId, "test"),
      );
      const courseExport = await findCourseExport(dbAdmin, courseId, target.id);
      const { operation } = await transferDriver.findLatestOperation(
        COURSE_TRANSFER_KINDS.COURSE,
        courseExport.id,
      );

      return transferDriver.transferOperation(operation.id);
    };

    it("mirrors every chapter, lesson, quiz question and SCORM module to the recipient", async () => {
      const { courseId } = await arrangeSourceCourseGraph();

      const targetCourseId = await shareCourse(courseId);

      const sourceGraph = await readCourseGraph(source.id, courseId);
      const targetGraph = await readCourseGraph(target.id, targetCourseId);
      expect(targetGraph.outline).toEqual(sourceGraph.outline);
      expectNoSharedIds(sourceGraph, targetGraph);
      expectScormCopiedIntoOwnStorage(sourceGraph, targetGraph);
    });

    it.each(REMOVED_SOURCE_ENTITY_CASES)(
      "removes a $removedEntity deleted at the source on the next sync and keeps the rest",
      async ({ removedEntity }) => {
        const sourceGraph = await arrangeSourceCourseGraph();
        const targetCourseId = await shareCourse(sourceGraph.courseId);
        const targetGraphBefore = await readCourseGraph(target.id, targetCourseId);

        await removeFromSource(removedEntity, sourceGraph);
        await syncSharedCourse(sourceGraph.courseId);

        const targetGraphAfter = await readCourseGraph(target.id, targetCourseId);
        expect(targetGraphAfter.outline).toEqual(
          (await readCourseGraph(source.id, sourceGraph.courseId)).outline,
        );
        Object.entries(targetGraphAfter.ids).forEach(([idGroup, survivingIds]) =>
          expect(targetGraphBefore.ids[idGroup as keyof CourseGraph["ids"]]).toEqual(
            expect.arrayContaining(survivingIds),
          ),
        );
      },
    );

    it("adds a chapter created at the source after sharing without recreating existing content", async () => {
      const { courseId } = await arrangeSourceCourseGraph();
      const targetCourseId = await shareCourse(courseId);
      const targetGraphBefore = await readCourseGraph(target.id, targetCourseId);

      await addBonusChapterToSource(courseId);
      await syncSharedCourse(courseId);

      const targetGraphAfter = await readCourseGraph(target.id, targetCourseId);
      expect(targetGraphAfter.outline).toEqual(
        (await readCourseGraph(source.id, courseId)).outline,
      );
      expect(targetGraphAfter.ids).toEqual({
        ...targetGraphBefore.ids,
        chapterIds: [...targetGraphBefore.ids.chapterIds, expect.any(String)],
        lessonIds: [...targetGraphBefore.ids.lessonIds, expect.any(String)],
      });
    });
  });
});
