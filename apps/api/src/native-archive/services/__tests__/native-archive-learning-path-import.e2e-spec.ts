import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";

import { SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq, inArray } from "drizzle-orm";
import { v5 as uuidv5 } from "uuid";

import { CourseTransferAssetService } from "src/course-transfer/services/course-transfer-asset.service";
import { CourseTransferMaterializerService } from "src/course-transfer/services/course-transfer-materializer.service";
import { dbAls } from "src/storage/db/db-als.store";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { chapters, courses, learningPaths, lessons } from "src/storage/schema";

import { createE2ETest } from "../../../../test/create-e2e-test";
import { createSettingsFactory } from "../../../../test/factory/settings.factory";
import { createUserFactory } from "../../../../test/factory/user.factory";
import { COURSE_SHARING_TABLES } from "../../../../test/helpers/course-sharing";
import { truncateTables } from "../../../../test/helpers/test-helpers";
import { NATIVE_ARCHIVE_KIND } from "../../native-archive.constants";
import { NativeArchiveImportService } from "../native-archive-import.service";

import {
  createInMemoryNativeArchiveStorage,
  createNativeArchiveCourseSnapshot,
  createNativeArchiveLearningPathSnapshot,
  createNativeArchiveScormFixture,
  writeNativeArchiveZip,
} from "./native-archive-import.e2e-utils";
import {
  FIRST_COURSE_HANDOUT,
  IMPORT_STEPS,
  SECOND_COURSE_HANDOUT,
} from "./native-archive-learning-path-import.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

type ImportStep = {
  step: (typeof IMPORT_STEPS)[keyof typeof IMPORT_STEPS];
  courseId?: UUIDType;
  insideTransaction: boolean;
};

const IMPORTED_TABLES: Parameters<typeof truncateTables>[1] = [
  ...COURSE_SHARING_TABLES,
  "scorm_scos",
  "scorm_packages",
];

describe("Native archive learning path import (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let tenantId: UUIDType;
  let importer: NativeArchiveImportService;
  let actor: CurrentUserType;
  let temporaryDirectory: string;
  let runAsTenant: <T>(tenantId: string, fn: () => Promise<T>) => Promise<T>;
  const storage = createInMemoryNativeArchiveStorage();

  beforeAll(async () => {
    const testContext = await createE2ETest({
      useDbProxy: true,
      customProviders: [storage.provider],
    });
    app = testContext.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    importer = app.get(NativeArchiveImportService);
    tenantId = testContext.defaultTenantId;
    runAsTenant = testContext.runAsTenant;
    temporaryDirectory = await mkdtemp(path.join(tmpdir(), "native-archive-path-import-e2e-"));
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, IMPORTED_TABLES);
    storage.copiedKeys.length = 0;

    actor = await runAsTenant(tenantId, async () => {
      await createSettingsFactory(db).create();
      const admin = await createUserFactory(db)
        .withAdminSettings(db)
        .create({ role: SYSTEM_ROLE_SLUGS.ADMIN });

      return { userId: admin.id, tenantId } as CurrentUserType;
    });
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await truncateTables(dbAdmin, IMPORTED_TABLES);
  });

  afterAll(async () => {
    await rm(temporaryDirectory, { recursive: true, force: true });
    await app.close();
  });

  const getTargetId = (sourceId: UUIDType) => uuidv5(`native-archive:${sourceId}`, tenantId);

  const createHandoutLesson = (handout: { sourceReference: string }) => {
    const { chapters, lessons } = createNativeArchiveCourseSnapshot(randomUUID(), {
      withContent: true,
    });

    return {
      chapters,
      lessons: lessons.map((lesson) => ({ ...lesson, fileS3Key: handout.sourceReference })),
    };
  };

  /** Two courses with their own files; the first one also carries a SCORM package. */
  const arrangeTwoCourseLearningPath = async () => {
    const [sourcePathId, firstSourceId, secondSourceId] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    const scorm = createNativeArchiveScormFixture();
    const firstHandoutLesson = createHandoutLesson(FIRST_COURSE_HANDOUT);
    const firstCourse = {
      ...scorm.snapshot,
      course: { ...scorm.snapshot.course, id: firstSourceId },
      chapters: [...scorm.snapshot.chapters, ...firstHandoutLesson.chapters],
      lessons: [...scorm.snapshot.lessons, ...firstHandoutLesson.lessons],
    };
    const secondCourse = {
      ...createNativeArchiveCourseSnapshot(secondSourceId),
      ...createHandoutLesson(SECOND_COURSE_HANDOUT),
    };

    const zipPath = await writeNativeArchiveZip(
      {
        kind: NATIVE_ARCHIVE_KIND.LEARNING_PATH,
        rootId: sourcePathId,
        courses: { [firstSourceId]: firstCourse, [secondSourceId]: secondCourse },
        learningPath: createNativeArchiveLearningPathSnapshot(
          [firstSourceId, secondSourceId],
          sourcePathId,
        ),
        files: [
          ...scorm.files,
          ...[FIRST_COURSE_HANDOUT, SECOND_COURSE_HANDOUT].map((handout) => ({
            path: handout.sourceReference,
            sourceReference: handout.sourceReference,
            contentType: handout.contentType,
            open: async () => Readable.from([Buffer.from(handout.content)]),
          })),
        ],
      },
      temporaryDirectory,
    );

    return {
      zipPath,
      targetPathId: getTargetId(sourcePathId),
      firstCourseId: getTargetId(firstSourceId),
      secondCourseId: getTargetId(secondSourceId),
    };
  };

  const importArchive = (zipPath: string) =>
    runAsTenant(tenantId, () => importer.importArchive(zipPath, actor));

  /** Records when the real import copies files, opens its transaction and writes course content. */
  const recordImportSteps = () => {
    const importSteps: ImportStep[] = [];
    const isInsideTransaction = () => Boolean(dbAls.getStore()?.trx);

    const assetService = app.get(CourseTransferAssetService);
    const copyCourseFiles = assetService.prepareCourse.bind(assetService);
    jest.spyOn(assetService, "prepareCourse").mockImplementation(async (input) => {
      const preparedCourse = await copyCourseFiles(input);
      importSteps.push({
        step: IMPORT_STEPS.COURSE_FILES_COPIED,
        courseId: input.destination.courseId,
        insideTransaction: isInsideTransaction(),
      });

      return preparedCourse;
    });

    const tenantDbRunnerService = importer["tenantDbRunnerService"];
    const openTransaction = tenantDbRunnerService.transaction.bind(tenantDbRunnerService);
    jest.spyOn(tenantDbRunnerService, "transaction").mockImplementation((writeRecords) => {
      if (isInsideTransaction()) return openTransaction(writeRecords);

      return openTransaction(() => {
        importSteps.push({ step: IMPORT_STEPS.TRANSACTION_OPENED, insideTransaction: true });

        return writeRecords();
      });
    });

    const materializerService = app.get(CourseTransferMaterializerService);
    const writeCourseContent = materializerService.duplicateCourse.bind(materializerService);
    jest
      .spyOn(materializerService, "duplicateCourse")
      .mockImplementation(async (preparedCourse, policy, targetCourse) => {
        const writtenCourse = await writeCourseContent(preparedCourse, policy, targetCourse);
        importSteps.push({
          step: IMPORT_STEPS.COURSE_CONTENT_WRITTEN,
          courseId: preparedCourse.destination.courseId,
          insideTransaction: isInsideTransaction(),
        });

        return writtenCourse;
      });

    return importSteps;
  };

  const findLessonFiles = (courseId: UUIDType) =>
    dbAdmin
      .select({ fileS3Key: lessons.fileS3Key })
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .where(eq(chapters.courseId, courseId));

  it("copies the files of both courses before opening the transaction that writes them", async () => {
    const { zipPath, firstCourseId, secondCourseId } = await arrangeTwoCourseLearningPath();
    const importSteps = recordImportSteps();

    const result = await importArchive(zipPath);

    expect(result.createdCourseIds).toEqual([firstCourseId, secondCourseId]);
    expect(importSteps).toEqual([
      {
        step: IMPORT_STEPS.COURSE_FILES_COPIED,
        courseId: firstCourseId,
        insideTransaction: false,
      },
      {
        step: IMPORT_STEPS.COURSE_FILES_COPIED,
        courseId: secondCourseId,
        insideTransaction: false,
      },
      { step: IMPORT_STEPS.TRANSACTION_OPENED, insideTransaction: true },
      {
        step: IMPORT_STEPS.COURSE_CONTENT_WRITTEN,
        courseId: firstCourseId,
        insideTransaction: true,
      },
      {
        step: IMPORT_STEPS.COURSE_CONTENT_WRITTEN,
        courseId: secondCourseId,
        insideTransaction: true,
      },
    ]);
    expect(await findLessonFiles(secondCourseId)).toEqual([
      { fileS3Key: expect.stringContaining(`master-course/${secondCourseId}/`) },
    ]);
  });

  it("leaves no rows or copied files when copying the second course's files fails", async () => {
    const { zipPath, targetPathId, firstCourseId, secondCourseId } =
      await arrangeTwoCourseLearningPath();
    const importSteps = recordImportSteps();
    storage.failCopiesInto(`master-course/${secondCourseId}/`);

    await expect(importArchive(zipPath)).rejects.toThrow("simulated file copy failure");

    expect(importSteps).toEqual([
      {
        step: IMPORT_STEPS.COURSE_FILES_COPIED,
        courseId: firstCourseId,
        insideTransaction: false,
      },
    ]);
    expect(
      await dbAdmin
        .select()
        .from(courses)
        .where(inArray(courses.id, [firstCourseId, secondCourseId])),
    ).toEqual([]);
    expect(
      await dbAdmin.select().from(learningPaths).where(eq(learningPaths.id, targetPathId)),
    ).toEqual([]);

    const firstCourseFileKeys = storage.copiedKeys.map(({ targetKey }) => targetKey);
    expect(firstCourseFileKeys).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`/master-course/${firstCourseId}/`),
        expect.stringContaining("/scorm/packages/"),
      ]),
    );
    expect(firstCourseFileKeys.filter((fileKey) => storage.has(fileKey))).toEqual([]);
  });
});
