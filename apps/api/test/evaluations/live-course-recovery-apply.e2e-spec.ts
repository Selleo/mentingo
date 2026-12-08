import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute } from "node:path";

import { SUPPORTED_LANGUAGES, SYSTEM_ROLE_PERMISSIONS, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { Value } from "@sinclair/typebox/value";
import request from "supertest";

import { CourseAuthoringApplicationService } from "src/luma/course-authoring-application.service";
import { frozenAuthoringExportSchema } from "src/luma/schema/course-authoring-application.schema";
import * as outbox from "src/outbox/outbox.constants";
import { DB } from "src/storage/db/db.providers";

import { createE2ETest } from "../create-e2e-test";
import { createCourseFactory } from "../factory/course.factory";
import { createCourseEnrollmentHelpers } from "../helpers/course-enrollment";

import type { DatabasePg } from "src/common";
import type { CommonShowBetaCourse } from "src/courses/schemas/showCourseCommon.schema";

type RecoveryCapture = {
  status?: string;
  output?: {
    sevenProposalHashesUnchanged?: boolean;
    allEightLessonIds?: string[];
    exportReadbackHashVerified?: boolean;
    frozenExportReadback?: unknown;
  };
};

const live = process.env.RUN_LIVE_COURSE_RECOVERY_APPLY === "1";

(live ? describe : describe.skip)("Apply a recovered native Luma course in Core", () => {
  let harness: Awaited<ReturnType<typeof createE2ETest>>;

  beforeAll(async () => {
    const database = new URL(process.env.DATABASE_TEST_URL ?? "");
    const luma = new URL(process.env.LUMA_BASE_URL ?? "");
    if (
      !["localhost", "127.0.0.1"].includes(database.hostname) ||
      !/^\/authoring_probe_[a-f0-9]+$/.test(database.pathname) ||
      !["localhost", "127.0.0.1"].includes(luma.hostname)
    ) {
      throw new Error(
        "Course recovery apply requires a disposable Core database and loopback Luma",
      );
    }
    harness = await createE2ETest({ useDbProxy: true });
    jest.spyOn(outbox, "isOutboxProcessingEnabled").mockReturnValue(true);
  }, 120_000);

  afterAll(async () => {
    jest.restoreAllMocks();
    await harness?.app.close();
  });

  it("applies the exact recovered export and reads back each lesson once", async () => {
    const input = process.env.LIVE_COURSE_RECOVERY_CAPTURE;
    const report = process.env.LIVE_COURSE_RECOVERY_APPLY_REPORT;
    if (!input || !report || !isAbsolute(input) || !isAbsolute(report)) {
      throw new Error("Absolute private capture and report paths are required");
    }
    const envelope = JSON.parse(await readFile(input, "utf8")) as { results?: RecoveryCapture[] };
    const recovery = envelope.results?.[0];
    const evidence = recovery?.output;
    const exported = evidence?.frozenExportReadback;
    if (
      recovery?.status !== "response_generated" ||
      !evidence?.sevenProposalHashesUnchanged ||
      !evidence.exportReadbackHashVerified ||
      evidence.allEightLessonIds?.length !== 8 ||
      !Value.Check(frozenAuthoringExportSchema, exported)
    ) {
      throw new Error("The native run has no verified recovered eight-lesson export");
    }

    const { app, defaultTenantId, runAsTenant } = harness;
    const db = app.get<DatabasePg>(DB);
    const runInTenant = <T>(work: () => Promise<T>) => runAsTenant(defaultTenantId, work);
    const actors = createCourseEnrollmentHelpers({ app, db, runInTenant });
    await actors.arrangeGlobalSettings();
    const { user, cookies } = await actors.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    await runInTenant(() =>
      createCourseFactory(db).create({
        id: exported.courseId,
        authorId: user.id,
        title: "Synthetic eight-lesson AX-17 recovery",
        thumbnailS3Key: null,
        baseLanguage: SUPPORTED_LANGUAGES.EN,
        availableLocales: [SUPPORTED_LANGUAGES.EN],
      }),
    );

    const job = {
      courseId: exported.courseId,
      sessionId: exported.sessionId,
      exportId: exported.exportId,
      actor: {
        userId: user.id,
        tenantId: defaultTenantId,
        email: user.email,
        permissions: SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLE_SLUGS.ADMIN],
        roleSlugs: [SYSTEM_ROLE_SLUGS.ADMIN],
      },
    };
    const applications = app.get(CourseAuthoringApplicationService);
    const receipt = await runInTenant(() => applications.process(job));
    expect(receipt.status).toBe("applied");
    expect(receipt.exportHash).toBe(exported.exportHash);
    expect(await runInTenant(() => applications.process(job))).toEqual(receipt);

    const readback = await request(app.getHttpServer())
      .get("/api/course/beta-course-by-id")
      .query({ id: exported.courseId, language: SUPPORTED_LANGUAGES.EN })
      .set("Cookie", cookies)
      .expect(200);
    const course = (readback.body as { data: CommonShowBetaCourse }).data;
    const lessons = course.chapters.flatMap((chapter) => chapter.lessons ?? []);
    const expectedIds = evidence.allEightLessonIds.map((id) => receipt.entityMappings[id] ?? id);
    expect(lessons.map(({ id }) => id).sort()).toEqual(expectedIds.sort());
    expect(lessons.every(({ description }) => Boolean(description?.trim()))).toBe(true);
    await writeFile(
      report,
      JSON.stringify(
        {
          exportId: receipt.exportId,
          exportHash: receipt.exportHash,
          applicationId: receipt.applicationId,
          reusedReceipt: true,
          persistedLessons: lessons.map(({ id, title }) => ({ id, title })),
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
  }, 120_000);
});
