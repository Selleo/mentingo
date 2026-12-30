import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { SUPPORTED_LANGUAGES, SYSTEM_ROLE_PERMISSIONS, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { Value } from "@sinclair/typebox/value";
import { load } from "cheerio";
import { eq, sql } from "drizzle-orm";

import { getCourseAuthoringContentFingerprint } from "src/common/utils/courseAuthoringBlocks";
import { AdminLessonService } from "src/lesson/services/adminLesson.service";
import { CourseAuthoringApplicationRepository } from "src/luma/course-authoring-application.repository";
import { CourseAuthoringApplicationService } from "src/luma/course-authoring-application.service";
import { CourseAuthoringApplyService } from "src/luma/course-authoring-apply.service";
import { CourseAuthoringContextService } from "src/luma/course-authoring-context.service";
import { courseAuthoringExportHash } from "src/luma/course-authoring-export-hash";
import { CourseAuthoringReceiptService } from "src/luma/course-authoring-receipt.service";
import { LumaService } from "src/luma/luma.service";
import { authoringOperationSchema } from "src/luma/schema/course-authoring-operations.schema";
import * as outboxConstants from "src/outbox/outbox.constants";
import { S3Service } from "src/s3/s3.service";
import { DB, DB_APP } from "src/storage/db/db.providers";
import { createTenantAwareDb } from "src/storage/db/tenant-aware-session";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import {
  aiJudgeConfigurations,
  aiMentorConfigurations,
  aiMentorLessons,
  assessments,
  assessmentQuestions,
  chapters,
  courseAuthoringApplications,
  lessons,
  outboxEvents,
  resourceEntity,
  resources,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createChapterFactory } from "../../../test/factory/chapter.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { createUserFactory } from "../../../test/factory/user.factory";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { PreparedCourseAuthoringApplication } from "src/luma/course-authoring.types";
import type { FrozenAuthoringExport } from "src/luma/schema/course-authoring-application.schema";
import type { AuthoringOperation } from "src/luma/schema/course-authoring-operations.schema";

const enabled = Boolean(process.env.AUTHORING_TEST_DATABASE_URL);
(enabled ? describe : describe.skip)("course authoring native lesson and quiz apply", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let runner: TenantDbRunnerService;
  let actor: CurrentUserType;
  let apply: CourseAuthoringApplyService;
  let courseId: string;
  let chapterId: string;
  let quizFixture: AuthoringOperation;

  beforeAll(async () => {
    const url = process.env.AUTHORING_TEST_DATABASE_URL;
    if (
      !url ||
      !/^\/authoring_probe_[a-f0-9]+$/.test(new URL(url).pathname) ||
      process.env.DATABASE_TEST_URL !== url
    )
      throw new Error("Explicit matching authoring_probe_<hex> scratch database URLs required");
    const test = await createE2ETest([
      {
        provide: DB,
        useFactory: (base: DatabasePg, tenantRunner: TenantDbRunnerService) =>
          createTenantAwareDb(base, tenantRunner),
        inject: [DB_APP, TenantDbRunnerService],
      },
    ]);
    app = test.app;
    db = app.get(DB);
    runner = app.get(TenantDbRunnerService);
    apply = app.get(CourseAuthoringApplyService);
    jest.spyOn(outboxConstants, "isOutboxProcessingEnabled").mockReturnValue(true);
    await runner.runWithTenant(test.defaultTenantId, async () => {
      await createSettingsFactory(db).create();
      const user = await createUserFactory(db).withAdminRole().create();
      actor = {
        userId: user.id,
        tenantId: test.defaultTenantId,
        email: user.email,
        permissions: SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLE_SLUGS.ADMIN],
        roleSlugs: [SYSTEM_ROLE_SLUGS.ADMIN],
      };
      const course = await createCourseFactory(db).create({
        authorId: user.id,
        availableLocales: ["en", "pl"],
      });
      courseId = course.id;
      chapterId = (
        await createChapterFactory(db).create({
          courseId,
          authorId: user.id,
          lessonCount: 0,
          displayOrder: 1,
        })
      ).id;
    });
    const raw: unknown = JSON.parse(
      await readFile(
        resolve(__dirname, "../../../../../docs/contracts/course-authoring/quiz-operation.json"),
        "utf8",
      ),
    );
    if (!Value.Check(authoringOperationSchema, raw))
      throw new Error("Invalid producer quiz fixture");
    quizFixture = raw;
  }, 120000);

  afterAll(async () => {
    jest.restoreAllMocks();
    if (app) await app.close();
  });

  function input(validQuiz: boolean): PreparedCourseAuthoringApplication {
    if (quizFixture.type !== "lesson.update" || quizFixture.payload.lessonType !== "quiz")
      throw new Error("Quiz fixture expected");
    const content: AuthoringOperation = {
      type: "lesson.create",
      operationId: randomUUID(),
      targetId: randomUUID(),
      chapterId,
      language: "en",
      baselineHash: null,
      dependencies: [],
      displayOrder: 0,
      payload: {
        lessonType: "content",
        title: "Source inspection",
        description:
          '<h2>Inspect the sender</h2><p>Compare the destination before opening a link.</p><img data-authoring-asset-id="lesson-image" alt="A message preview">',
      },
    };
    const quiz: AuthoringOperation = {
      type: "lesson.create",
      operationId: randomUUID(),
      targetId: randomUUID(),
      chapterId,
      language: "en",
      baselineHash: null,
      dependencies: [content.operationId],
      displayOrder: 1,
      payload: {
        ...quizFixture.payload,
        questions: quizFixture.payload.questions.map((question, index) => ({
          ...question,
          photoS3Key: question.photoS3Key ? "authoring-asset:quiz-image" : null,
          options: question.options.map((option) => ({
            ...option,
            isCorrect: validQuiz || index !== 0 ? option.isCorrect : false,
          })),
        })),
      },
    };
    const mentor: AuthoringOperation = {
      type: "lesson.create",
      operationId: randomUUID(),
      targetId: randomUUID(),
      chapterId,
      language: "en",
      baselineHash: null,
      dependencies: [],
      displayOrder: 2,
      payload: {
        lessonType: "ai_mentor",
        title: "Practice verification",
        description: "Practice assessing an unexpected request.",
        name: "Practice coach",
        configurationType: "teacher",
        configuration: {
          taskGoal: "Explain safe verification.",
          expertise: "Security awareness",
          contentScope: "Phishing requests",
          teachingStyle: "guided_discovery",
          feedbackGuidance: null,
          openingInstruction: null,
          additionalInstructions: null,
        },
        judgeConfiguration: {
          taskGoal: "Assess safe verification.",
          passingThresholdPercent: 70,
          criteria: [
            {
              ref: "C1",
              title: "Verifies the request",
              expectedBehavior: "Checks the sender and destination.",
              maxScore: 5,
              scoreGuidance: Array.from({ length: 6 }, (_, score) => ({
                score,
                description: `Demonstrates ${score} of the five verification steps.`,
                example: null,
              })),
            },
          ],
          blockingErrors: [{ ref: "B1", description: "Shares credentials." }],
        },
        sourceVersionIds: [],
        avatarAssetId: "00000000-0000-4000-8000-000000000901",
        voiceMode: "preset",
        ttsPreset: "female",
        customTtsReference: null,
        preparedResourceIds: [],
      },
    };
    return {
      courseId,
      sessionId: randomUUID(),
      exportId: randomUUID(),
      exportHash: "a".repeat(64),
      operations: [content, quiz, mentor],
      assetMappings: {
        "quiz-image": `${actor.tenantId}/course-authoring/quiz-image.png`,
        "00000000-0000-4000-8000-000000000901": `${actor.tenantId}/course-authoring/mentor-avatar.png`,
        "lesson-image": `${actor.tenantId}/course-authoring/lesson-image.png`,
      },
      assetMimeTypes: {
        "quiz-image": "image/png",
        "00000000-0000-4000-8000-000000000901": "image/png",
        "lesson-image": "image/png",
      },
      preparedDocumentIds: {},
    };
  }

  it("rolls back real content, resource/search effects, chapter counts and durable events when a later quiz is invalid", async () => {
    const prepared = input(false);
    await runner.runWithTenant(actor.tenantId, async () => {
      for (const key of Object.values(prepared.assetMappings))
        await app
          .get(CourseAuthoringApplicationRepository)
          .recordStagedAsset(actor.tenantId, prepared.sessionId, prepared.exportId, key);
      const eventsBefore = await db.select({ id: outboxEvents.id }).from(outboxEvents);
      await expect(apply.applyPreparedExport(prepared, actor)).rejects.toThrow();
      expect(await db.select().from(lessons).where(eq(lessons.chapterId, chapterId))).toHaveLength(
        0,
      );
      expect(await db.select().from(assessments)).toHaveLength(0);
      expect(await db.select().from(courseAuthoringApplications)).toHaveLength(0);
      expect(await db.select({ id: outboxEvents.id }).from(outboxEvents)).toHaveLength(
        eventsBefore.length,
      );
      expect(
        (await db.select().from(chapters).where(eq(chapters.id, chapterId)))[0].lessonCount,
      ).toBe(0);
    });
  });

  it("persists canonical quiz children, stable content blocks and exact ordering through native services, then deduplicates retry", async () => {
    const prepared = input(true);
    await runner.runWithTenant(actor.tenantId, async () => {
      for (const key of Object.values(prepared.assetMappings))
        await app
          .get(CourseAuthoringApplicationRepository)
          .recordStagedAsset(actor.tenantId, prepared.sessionId, prepared.exportId, key);
      const result = await apply.applyPreparedExport(prepared, actor);
      const stored = await db
        .select()
        .from(lessons)
        .where(eq(lessons.chapterId, chapterId))
        .orderBy(lessons.displayOrder);
      expect(stored.map((lesson) => lesson.type)).toEqual(["content", "quiz", "ai_mentor"]);
      expect(stored.map((lesson) => lesson.displayOrder)).toEqual([1, 2, 3]);
      expect(stored[0]?.description?.en ?? "").toContain("data-authoring-block-id");
      expect(stored[0]?.description?.en ?? "").toContain("/api/lesson/lesson-resource/");
      expect(
        await db.select().from(resourceEntity).where(eq(resourceEntity.entityId, stored[0].id)),
      ).toHaveLength(1);
      expect(await db.select().from(assessments)).toHaveLength(1);
      expect(await db.select().from(assessmentQuestions)).toHaveLength(10);
      expect(
        (await db.select().from(chapters).where(eq(chapters.id, chapterId)))[0].lessonCount,
      ).toBe(3);
      expect(await db.select().from(aiMentorConfigurations)).toHaveLength(1);
      expect(await db.select().from(aiJudgeConfigurations)).toHaveLength(1);
      const [savedMentor] = await db
        .select({ avatarReference: aiMentorLessons.avatarReference })
        .from(aiMentorLessons);
      expect(savedMentor?.avatarReference).toBe(
        `${actor.tenantId}/course-authoring/mentor-avatar.png`,
      );
      expect(await apply.applyPreparedExport(prepared, actor)).toEqual(result);
      expect(await db.select().from(courseAuthoringApplications)).toHaveLength(1);
      expect(await db.select().from(lessons).where(eq(lessons.chapterId, chapterId))).toHaveLength(
        3,
      );
      const contextService = app.get(CourseAuthoringContextService);
      const overview = await contextService.getContext(
        courseId,
        { language: SUPPORTED_LANGUAGES.EN },
        actor,
      );
      expect(
        overview.chapters[0]?.lessons.find((lesson) => lesson.lessonType === "quiz")?.quiz,
      ).toBeUndefined();
      const chapterContext = await contextService.getContext(
        courseId,
        { language: SUPPORTED_LANGUAGES.EN },
        actor,
        [chapterId],
      );
      const quiz = chapterContext.chapters[0]?.lessons.find(
        (lesson) => lesson.lessonType === "quiz",
      )?.quiz;
      expect(quiz?.questions.map((question) => question.questionType)).toEqual([
        "single_choice",
        "multiple_choice",
        "true_or_false",
        "photo_question_single_choice",
        "photo_question_multiple_choice",
        "fill_in_the_blanks_text",
        "fill_in_the_blanks_dnd",
        "brief_response",
        "detailed_response",
        "scale_1_5",
      ]);
      expect(quiz?.questions[3]?.photoS3Key).toBe(
        `${actor.tenantId}/course-authoring/quiz-image.png`,
      );
      expect(quiz?.questions[5]?.blanks[0]?.answerSets[0]?.acceptedAnswers).toEqual([
        "verify",
        "check",
      ]);
      expect(quiz?.questions[6]?.dragAndDropOptions[0]?.targetBlankId).toBe(
        quiz?.questions[6]?.blanks[0]?.id,
      );
      expect(quiz?.questions[7]?.openTextSettings?.reviewerInstructions).toBe(
        "Check for verification before action.",
      );
      const mentor = chapterContext.chapters[0]?.lessons.find(
        (lesson) => lesson.lessonType === "ai_mentor",
      );
      expect(mentor?.mentorConfiguration?.type).toBe("teacher");
      if (mentor?.mentorConfiguration?.type === "teacher")
        expect(mentor.mentorConfiguration.taskGoal).toBe("Explain safe verification.");
      expect(mentor?.judgeConfiguration?.criteria[0]?.title).toBe("Verifies the request");
      await expect(
        contextService.getContext(courseId, { language: SUPPORTED_LANGUAGES.EN }, actor, [
          randomUUID(),
        ]),
      ).rejects.toThrow("courseAuthoring.errors.targetOutsideCourse");
    });
  });

  it.each(["html", "plain", "empty"] as const)(
    "applies a frozen image insertion to %s content through verified native persistence",
    async (shape) => {
      await runner.runWithTenant(actor.tenantId, async () => {
        const anchor = randomUUID();
        const sibling = randomUUID();
        const assetId = randomUUID();
        const richOriginal = `<h2 data-authoring-block-id="${anchor}">Approved original heading</h2><p data-authoring-block-id="${sibling}"><strong>Every</strong> original sentence stays.</p>`;
        let original = "";
        if (shape === "html") original = richOriginal;
        if (shape === "plain") original = "Legacy plain text & comparison < 3 stays unchanged.";
        const lessonId = await app
          .get(AdminLessonService)
          .createLessonForChapter(
            { chapterId, type: "content", title: "Image-only edit", description: original },
            actor,
            "en",
          );
        // Reproduce old imported/seeded rows that bypassed native HTML normalization.
        if (shape !== "html") {
          await db
            .update(lessons)
            .set({
              description: sql`jsonb_build_object(${
                SUPPORTED_LANGUAGES.EN
              }::text, ${original}::text, ${SUPPORTED_LANGUAGES.PL}::text, ${"Inny język"}::text)`,
            })
            .where(eq(lessons.id, lessonId));
        }
        const contextService = app.get(CourseAuthoringContextService);
        await contextService.prepareBlockIdentities(courseId, "en", actor, [lessonId]);
        const context = await contextService.getContext(
          courseId,
          { language: SUPPORTED_LANGUAGES.EN, lessonIds: [lessonId] },
          actor,
        );
        const baseline = context.chapters
          .flatMap((chapter) => chapter.lessons)
          .find((lesson) => lesson.id === lessonId);
        if (!baseline) throw new Error("Image insertion baseline missing");
        const targetBlock = baseline.blocks?.[0];
        if (!targetBlock) throw new Error("Prepared image insertion anchor missing");
        if (shape !== "html") expect(load(baseline.description ?? "").text()).toBe(original);
        const preparedBaseline = baseline.baselineHash;
        await contextService.prepareBlockIdentities(courseId, "en", actor, [lessonId]);
        const repeatedContext = await contextService.getContext(
          courseId,
          { language: "en", lessonIds: [lessonId] },
          actor,
        );
        expect(
          repeatedContext.chapters
            .flatMap((chapter) => chapter.lessons)
            .find((lesson) => lesson.id === lessonId)?.baselineHash,
        ).toBe(preparedBaseline);
        const [beforeLesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
        if (!beforeLesson) throw new Error("Persisted baseline missing");
        const bytes = Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7XkAAAAASUVORK5CYII=",
          "base64",
        );
        const sha256 = createHash("sha256").update(bytes).digest("hex");
        const exported: FrozenAuthoringExport = {
          schemaVersion: 1,
          courseId,
          sessionId: randomUUID(),
          exportId: randomUUID(),
          language: "en",
          exportHash: "0".repeat(64),
          proposalIds: [randomUUID()],
          createdAt: new Date().toISOString(),
          operations: [
            {
              type: "lesson.image.insert",
              operationId: randomUUID(),
              targetId: lessonId,
              baselineHash: baseline.baselineHash,
              language: "en",
              dependencies: [],
              payload: {
                assetId,
                anchorBlockId: targetBlock.id,
                position: "after",
                caption: "Actual source image",
                altText: "Single pixel source",
              },
            },
          ],
          assets: [
            {
              assetId,
              sha256,
              byteSize: bytes.length,
              mimeType: "image/png",
              revision: 1,
              required: true,
            },
          ],
        };
        exported.exportHash = courseAuthoringExportHash(exported);
        const downloadAsset = jest.fn().mockResolvedValue({ assetId, revision: 1, bytes });
        const recordReceipt = jest.fn().mockResolvedValue(undefined);
        if (shape === "html")
          recordReceipt.mockRejectedValueOnce(new Error("Synthetic receipt acknowledgement loss"));
        const client = {
          authoring: {
            getExport: jest.fn().mockResolvedValue(exported),
            getSession: jest.fn().mockResolvedValue({
              schemaVersion: 1,
              courseId,
              sessionId: exported.sessionId,
              language: "en",
              status: "active",
              snapshotSequence: 0,
              workspaceRevision: 0,
              records: [],
              tasks: [],
            }),
            downloadAsset,
            recordReceipt,
          },
        };
        const stagedBytes = new Map<string, Buffer>();
        const spies = [
          jest
            .spyOn(app.get(LumaService), "getLumaClient")
            .mockResolvedValue(
              client as unknown as Awaited<ReturnType<LumaService["getLumaClient"]>>,
            ),
          jest.spyOn(S3Service.prototype, "uploadFile").mockImplementation(async (buffer, key) => {
            if (!Buffer.isBuffer(buffer)) throw new Error("Expected verified asset bytes");
            stagedBytes.set(key, Buffer.from(buffer));
          }),
        ];
        try {
          const job = {
            courseId,
            sessionId: exported.sessionId,
            exportId: exported.exportId,
            actor,
          };
          const service = app.get(CourseAuthoringApplicationService);
          const receiptJob = {
            tenantId: actor.tenantId,
            courseId,
            sessionId: exported.sessionId,
            exportId: exported.exportId,
            exportHash: exported.exportHash,
          };
          const repository = app.get(CourseAuthoringApplicationRepository);
          if (shape === "html") {
            await expect(service.process(job)).rejects.toThrow(
              "Synthetic receipt acknowledgement loss",
            );
            expect(await repository.pendingReceipts(actor.tenantId)).toContainEqual({
              courseId,
              sessionId: exported.sessionId,
              exportId: exported.exportId,
              exportHash: exported.exportHash,
            });
          } else {
            await service.process(job);
          }
          const [saved] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
          if (!saved) throw new Error("Saved image lesson missing");
          const $ = load(saved.description?.en ?? "");
          expect($(`[data-authoring-block-id="${targetBlock.id}"]`).next().is("figure")).toBe(true);
          const resourceId = $("figure [data-node-type=image]").attr("data-resource-id");
          if (!resourceId) throw new Error("Native image resource missing");
          const [resource] = await db.select().from(resources).where(eq(resources.id, resourceId));
          if (!resource) throw new Error("Resource row missing");
          expect(resource.contentType).toBe("image/png");
          const uploaded = stagedBytes.get(resource.reference);
          expect(uploaded).toEqual(bytes);
          expect(
            createHash("sha256")
              .update(uploaded ?? Buffer.alloc(0))
              .digest("hex"),
          ).toBe(sha256);
          $("figure").remove();
          // Native lesson writes recalculate derived block indexes; the existing baseline
          // fingerprint excludes only those positional attributes, preserving all authored HTML.
          expect(getCourseAuthoringContentFingerprint($("body").html() ?? "")).toBe(
            getCourseAuthoringContentFingerprint(beforeLesson.description?.en ?? original),
          );
          const {
            description: _beforeDescription,
            updatedAt: _beforeUpdated,
            ...beforeSettings
          } = beforeLesson;
          const {
            description: _afterDescription,
            updatedAt: _afterUpdated,
            ...afterSettings
          } = saved;
          expect(afterSettings).toEqual({
            ...beforeSettings,
            contentRevision: beforeLesson.contentRevision + 1,
          });
          if (shape !== "html") expect(saved.description?.pl).toBe("Inny język");
          expect(
            await db.select().from(resourceEntity).where(eq(resourceEntity.entityId, lessonId)),
          ).toHaveLength(1);
          if (shape === "html") {
            await app.get(CourseAuthoringReceiptService).deliver(receiptJob);
            expect(recordReceipt).toHaveBeenCalledTimes(2);
            expect(recordReceipt.mock.calls[0]).toEqual(recordReceipt.mock.calls[1]);
            const pending = await repository.pendingReceipts(actor.tenantId);
            expect(pending.some((receipt) => receipt.exportId === exported.exportId)).toBe(false);
          } else {
            await service.process(job);
          }
          expect(downloadAsset).toHaveBeenCalledTimes(1);
          expect(stagedBytes.size).toBe(1);
          expect(
            await db.select().from(resourceEntity).where(eq(resourceEntity.entityId, lessonId)),
          ).toHaveLength(1);
          const [retried] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
          expect(retried?.description).toEqual(saved.description);
          expect(retried?.contentRevision).toBe(saved.contentRevision);
        } finally {
          spies.forEach((spy) => spy.mockRestore());
        }
      });
    },
  );
  it.each(["curriculum", "inline"])("guards concurrent %s and AI edits", async (editor) => {
    await runner.runWithTenant(actor.tenantId, async () => {
      const language = SUPPORTED_LANGUAGES.EN;
      const lessonService = app.get(AdminLessonService);
      const lessonId = await lessonService.createLessonForChapter(
        {
          chapterId,
          type: "content",
          title: "Original title",
          description: "<p>Original body</p>",
        },
        actor,
        language,
      );
      const contextService = app.get(CourseAuthoringContextService);
      const readBaseline = async () => {
        const context = await contextService.getContext(courseId, { language }, actor, [chapterId]);
        const lesson = context.chapters[0]?.lessons.find((item) => item.id === lessonId);
        if (!lesson) throw new Error("Missing lesson baseline");
        return lesson.baselineHash;
      };
      const sessionId = randomUUID();
      const generatedBody = "<p>Generated lesson body</p>";
      const prepare = (baselineHash: string): PreparedCourseAuthoringApplication => ({
        courseId,
        sessionId,
        exportId: randomUUID(),
        exportHash: createHash("sha256").update(baselineHash).digest("hex"),
        operations: [
          {
            type: "lesson.metadata.update",
            operationId: randomUUID(),
            targetId: lessonId,
            language,
            baselineHash,
            dependencies: [],
            payload: { description: generatedBody },
          },
        ],
        assetMappings: {},
        assetMimeTypes: {},
        preparedDocumentIds: {},
      });

      const stale = prepare(await readBaseline());
      const manualTitle = "Title saved while AI was working";
      if (editor === "inline") {
        const base = await lessonService.getInlineLesson(lessonId, language, actor);
        await lessonService.saveInlineLesson(
          lessonId,
          {
            language,
            title: manualTitle,
            expectedRevision: base.revision,
            courseVersionId: base.courseVersionId,
            versionMinor: base.versionMinor,
          },
          actor,
        );
      } else {
        await lessonService.updateLesson(lessonId, { language, title: manualTitle }, actor);
      }
      const [before] = await db.select().from(lessons).where(eq(lessons.id, lessonId));

      await expect(apply.applyPreparedExport(stale, actor)).rejects.toThrow(
        "courseAuthoring.errors.baselineChanged",
      );
      expect(await db.select().from(lessons).where(eq(lessons.id, lessonId))).toEqual([before]);
      const repository = app.get(CourseAuthoringApplicationRepository);
      expect(await repository.findReceipt(courseId, stale.exportId, actor.tenantId)).toBeNull();

      const refreshed = prepare(await readBaseline());
      const openLesson = await lessonService.getInlineLesson(lessonId, language, actor);
      await apply.applyPreparedExport(refreshed, actor);
      const [saved] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
      expect(saved?.title?.en).toBe(manualTitle);
      expect(load(saved?.description?.en ?? "")("body").text()).toBe("Generated lesson body");
      expect(saved?.contentRevision).toBe(openLesson.revision + 1);
      await expect(
        lessonService.saveInlineLesson(
          lessonId,
          {
            language,
            description: "<p>Change from a stale tab</p>",
            expectedRevision: openLesson.revision,
            courseVersionId: openLesson.courseVersionId,
            versionMinor: openLesson.versionMinor,
          },
          actor,
        ),
      ).rejects.toThrow("studentLessonView.inline.conflict");
      expect(await db.select().from(lessons).where(eq(lessons.id, lessonId))).toEqual([saved]);
    });
  });
});
