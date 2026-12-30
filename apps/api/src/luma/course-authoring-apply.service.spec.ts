import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { ASSESSMENT_QUESTION_TYPES, ASSESSMENT_SCORING_MODES } from "@repo/shared";
import { FormatRegistry } from "@sinclair/typebox";
import { load as loadHtml } from "cheerio";
import { validate } from "uuid";

import { CourseAuthoringApplyService } from "./course-authoring-apply.service";
import {
  mentorCourseContextKey,
  mentorTargetedContextKey,
} from "./course-authoring-mentor-context";

import type { PreparedCourseAuthoringApplication } from "./course-authoring.types";
import type { AuthoringOperation } from "./schema/course-authoring-operations.schema";
import type { CurrentUserType } from "src/common/types/current-user.type";

jest.mock("src/outbox/outbox.constants", () => ({
  isOutboxProcessingEnabled: jest.fn(() => true),
}));

const courseId = "00000000-0000-4000-8000-000000000001";
const chapterId = "00000000-0000-4000-8000-000000000002";
const lessonId = "00000000-0000-4000-8000-000000000003";
const operationId = "00000000-0000-4000-8000-000000000004";
const sourceVersionId = "00000000-0000-4000-8000-000000000006";
const actor: CurrentUserType = {
  userId: courseId,
  tenantId: chapterId,
  email: "author@example.test",
  permissions: [],
  roleSlugs: [],
};

const createMentorOperation = (sourceVersionIds: string[]): AuthoringOperation => ({
  type: "lesson.create",
  operationId,
  targetId: operationId,
  chapterId,
  displayOrder: 0,
  baselineHash: null,
  language: "en",
  dependencies: [],
  payload: {
    lessonType: "ai_mentor",
    title: "Course coach",
    description: "Practice the course skills.",
    name: "Course coach",
    configurationType: "teacher",
    configuration: {
      taskGoal: "Apply course skills.",
      openingInstruction: null,
      additionalInstructions: null,
      expertise: "Course content",
      contentScope: "The current course",
      teachingStyle: "guided_discovery",
      feedbackGuidance: null,
    },
    judgeConfiguration: {
      taskGoal: "Assess application of course skills.",
      passingThresholdPercent: 70,
      criteria: [
        {
          ref: "C1",
          title: "Applies the material",
          expectedBehavior: "Uses the course lesson content.",
          maxScore: 5,
          scoreGuidance: [
            { score: 5, description: "Applies the lesson accurately.", example: null },
          ],
        },
      ],
      blockingErrors: [],
    },
    sourceVersionIds,
    avatarAssetId: null,
    preparedResourceIds: [],
  },
});

describe("CourseAuthoringApplyService reviewed assessment guard", () => {
  beforeAll(() => FormatRegistry.Set("uuid", validate));
  function setup() {
    const persistedLessonType = jest.fn().mockReturnValue("quiz");
    const persistedLessonDescription = jest.fn().mockReturnValue("");
    let lessonRowsSelected = false;
    const readChapters = jest.fn().mockResolvedValue([{ id: chapterId }]);
    const readLessons = jest.fn().mockImplementation(async () => [
      { id: lessonId, chapterId },
      ...createLessonForChapter.mock.calls.map(([input]) => ({
        id: operationId,
        chapterId: input.chapterId,
      })),
      ...createAiMentorLesson.mock.calls.map(([input]) => ({
        id: operationId,
        chapterId: input.chapterId,
      })),
      ...saveQuizFromAuthoring.mock.calls.map(([input]) => ({
        id: operationId,
        chapterId: input.chapterId,
      })),
    ]);
    const query = {
      from: jest.fn(),
      innerJoin: jest.fn(),
      where: jest.fn(),
      orderBy: jest
        .fn()
        .mockImplementation(() => (lessonRowsSelected ? readLessons() : readChapters())),
      for: jest.fn().mockResolvedValue([]),
      *[Symbol.iterator]() {
        yield {
          id: chapterId,
          description: persistedLessonDescription(),
          type: persistedLessonType(),
        };
      },
    };
    query.from.mockReturnValue(query);
    query.innerJoin.mockReturnValue(query);
    query.where.mockReturnValue(query);
    const persistedLessonCount = jest.fn().mockReturnValue(100);
    const countQuery = { from: jest.fn(), where: jest.fn() };
    countQuery.from.mockReturnValue(countQuery);
    countQuery.where.mockImplementation(async () => [{ value: persistedLessonCount() }]);
    const imageResources = jest.fn().mockResolvedValue([]);
    const transaction = {
      execute: jest.fn(),
      select: jest.fn().mockImplementation((fields: Record<string, unknown>) => {
        lessonRowsSelected = "chapterId" in fields;
        if ("reference" in fields && "id" in fields) {
          const images = {
            from: jest.fn().mockReturnThis(),
            innerJoin: jest.fn().mockReturnThis(),
            where: imageResources,
          };
          return images;
        }
        return "value" in fields ? countQuery : query;
      }),
    };
    const context = {
      authorize: jest.fn(),
      getContext: jest.fn().mockResolvedValue({
        baselineHash: "course",
        fieldHashes: {},
        chapters: [
          {
            id: chapterId,
            baselineHash: "chapter",
            deletionBaselineHash: "c".repeat(64),
            lessons: [
              {
                id: lessonId,
                baselineHash: "b".repeat(64),
                lessonType: "quiz",
                assessmentAttemptCount: 2,
              },
            ],
          },
        ],
      }),
    };
    const removeLesson = jest.fn();
    const removeChapter = jest.fn();
    const updateChapter = jest.fn();
    const createChapterForCourse = jest.fn().mockResolvedValue({ id: chapterId });
    const updateChapterDisplayOrder = jest.fn();
    const createLessonForChapter = jest.fn().mockResolvedValue(operationId);
    const createAiMentorLesson = jest.fn().mockResolvedValue(operationId);
    const updateLesson = jest.fn();
    const updateLessonDisplayOrder = jest.fn();
    const saveQuizFromAuthoring = jest.fn().mockResolvedValue(operationId);
    const createLessonResources = jest.fn().mockResolvedValue([{ id: lessonId }]);
    const assignDocumentToAiMentorLesson = jest.fn().mockResolvedValue(undefined);
    const replaceCourseAuthoringMentorContext = jest.fn().mockResolvedValue(undefined);
    const lessonService = {
      removeLesson,
      createLessonForChapter,
      createAiMentorLesson,
      updateLesson,
      updateLessonDisplayOrder,
      saveQuizFromAuthoring,
    };
    const applyOnce = jest.fn().mockImplementation(async (_claim, execute) => execute(transaction));
    type Dependencies = ConstructorParameters<typeof CourseAuthoringApplyService>;
    const service = new CourseAuthoringApplyService(
      transaction as unknown as Dependencies[0],
      context as unknown as Dependencies[1],
      { applyOnce } as unknown as Dependencies[2],
      {
        removeChapter,
        updateChapter,
        createChapterForCourse,
        updateChapterDisplayOrder,
      } as unknown as Dependencies[3],
      lessonService as unknown as Dependencies[4],
      {} as Dependencies[5],
      {} as Dependencies[6],
      {} as Dependencies[7],
      {
        assignDocumentToAiMentorLesson,
        replaceCourseAuthoringMentorContext,
      } as unknown as Dependencies[8],
      { createLessonResources } as unknown as Dependencies[9],
      {
        runContentWrite: jest.fn((_target: unknown, write: () => Promise<unknown>) => write()),
      } as unknown as Dependencies[10],
    );
    const input: PreparedCourseAuthoringApplication = {
      courseId,
      sessionId: chapterId,
      exportId: operationId,
      exportHash: "a".repeat(64),
      assetMappings: {},
      assetMimeTypes: {},
      preparedDocumentIds: {},
      operations: [
        {
          type: "lesson.delete",
          operationId,
          targetId: lessonId,
          baselineHash: "b".repeat(64),
          language: "en",
          dependencies: [],
        },
      ],
    };
    return {
      service,
      persistedLessonCount,
      imageResources,
      lockedRows: query.for,
      persistedLessonType,
      persistedLessonDescription,
      readChapters,
      readLessons,
      input,
      context,
      removeLesson,
      removeChapter,
      createChapterForCourse,
      updateChapterDisplayOrder,
      updateLessonDisplayOrder,
      createLessonForChapter,
      createAiMentorLesson,
      updateLesson,
      saveQuizFromAuthoring,
      createLessonResources,
      assignDocumentToAiMentorLesson,
      replaceCourseAuthoringMentorContext,
    };
  }
  it.each([
    [2, 1, 0],
    [2, 0],
  ])(
    "persists approved positions for full and partial out-of-order sibling selections (%j)",
    async (...arrivalOrder) => {
      const test = setup();
      const chapterIds = [7, 8, 9].map(
        (value) => `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`,
      );
      const lessonIds = [10, 11, 12].map(
        (value) => `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`,
      );
      const chapters: string[] = [];
      const lessons: string[] = [];
      const move = (ids: string[], id: string, oneBasedIndex: number) => {
        const from = ids.indexOf(id);
        ids.splice(from, 1);
        ids.splice(oneBasedIndex - 1, 0, id);
      };
      test.context.getContext.mockResolvedValue({
        baselineHash: "course",
        fieldHashes: {},
        chapters: [],
      });
      test.createChapterForCourse.mockImplementation(async ({ title }: { title: string }) => {
        chapters.push(title);
        return { id: title };
      });
      test.updateChapterDisplayOrder.mockImplementation(
        async ({ chapterId: id, displayOrder }: { chapterId: string; displayOrder: number }) => {
          expect(chapters).toHaveLength(arrivalOrder.length);
          move(chapters, id, displayOrder);
        },
      );
      test.createLessonForChapter.mockImplementation(async ({ title }: { title: string }) => {
        lessons.push(title);
        return title;
      });
      test.updateLessonDisplayOrder.mockImplementation(
        async ({ lessonId: id, displayOrder }: { lessonId: string; displayOrder: number }) => {
          expect(lessons).toHaveLength(arrivalOrder.length);
          expect(displayOrder).toBeLessThanOrEqual(lessons.length);
          move(lessons, id, displayOrder);
        },
      );
      test.readChapters.mockImplementation(async () => chapters.map((id) => ({ id })));
      test.readLessons.mockImplementation(async () =>
        lessons.map((id) => ({ id, chapterId: chapterIds[0] })),
      );
      test.input.operations = arrivalOrder.flatMap((index) => [
        {
          type: "chapter.create" as const,
          operationId: chapterIds[index],
          targetId: chapterIds[index],
          baselineHash: null,
          language: "en" as const,
          dependencies: [],
          payload: { title: chapterIds[index], displayOrder: index },
        },
        {
          type: "lesson.create" as const,
          operationId: lessonIds[index],
          targetId: lessonIds[index],
          chapterId: chapterIds[0],
          displayOrder: index,
          baselineHash: null,
          language: "en" as const,
          dependencies: [chapterIds[0]],
          payload: {
            lessonType: "content" as const,
            title: lessonIds[index],
            description: "<p>Example</p>",
          },
        },
      ]);
      await test.service.applyPreparedExport(test.input, actor);
      expect(chapters).toEqual(chapterIds.filter((_, index) => arrivalOrder.includes(index)));
      expect(lessons).toEqual(lessonIds.filter((_, index) => arrivalOrder.includes(index)));
      expect(test.readChapters).toHaveBeenCalledTimes(1);
      expect(test.readLessons).toHaveBeenCalledTimes(1);
    },
  );

  it("applies a simultaneous right-moving layout without shifting earlier requested slots", async () => {
    const test = setup();
    const ids = [7, 8, 9, 10].map(
      (index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    );
    const nativeOrder = [...ids];
    test.context.getContext.mockResolvedValue({
      baselineHash: "course",
      fieldHashes: {},
      chapters: ids.map((id) => ({ id, baselineHash: "b".repeat(64), lessons: [] })),
    });
    test.readChapters.mockImplementation(async () => nativeOrder.map((id) => ({ id })));
    test.readLessons.mockResolvedValue([]);
    test.updateChapterDisplayOrder.mockImplementation(
      async ({ chapterId: id, displayOrder }: { chapterId: string; displayOrder: number }) => {
        nativeOrder.splice(nativeOrder.indexOf(id), 1);
        nativeOrder.splice(displayOrder - 1, 0, id);
      },
    );
    test.input.operations = ids.slice(0, 2).map((id, index) => ({
      type: "chapter.update",
      operationId: id,
      targetId: id,
      baselineHash: "b".repeat(64),
      language: "en",
      dependencies: [],
      payload: { title: "Updated title", displayOrder: index + 2 },
    }));
    await test.service.applyPreparedExport(test.input, actor);
    expect(nativeOrder).toEqual([ids[2], ids[3], ids[0], ids[1]]);
    expect(test.updateChapterDisplayOrder).toHaveBeenCalledTimes(4);
  });

  it("rejects a lesson update claiming another existing chapter as its parent", async () => {
    const test = setup();
    const otherChapterId = "00000000-0000-4000-8000-000000000007";
    test.context.getContext.mockResolvedValue({
      baselineHash: "course",
      fieldHashes: {},
      chapters: [
        {
          id: chapterId,
          baselineHash: "a".repeat(64),
          lessons: [
            {
              id: lessonId,
              baselineHash: "b".repeat(64),
              lessonType: "content",
              assessmentAttemptCount: 0,
            },
          ],
        },
        { id: otherChapterId, baselineHash: "a".repeat(64), lessons: [] },
      ],
    });
    test.input.operations = [
      {
        type: "lesson.update",
        operationId,
        targetId: lessonId,
        chapterId: otherChapterId,
        baselineHash: "b".repeat(64),
        language: "en",
        dependencies: [],
        payload: { lessonType: "content", title: "Unchanged", description: "<p>Content</p>" },
      },
    ];
    await expect(test.service.applyPreparedExport(test.input, actor)).rejects.toThrow(
      "courseAuthoring.errors.targetOutsideCourse",
    );
    expect(test.updateLesson).not.toHaveBeenCalled();
    expect(test.updateLessonDisplayOrder).not.toHaveBeenCalled();
  });

  it.each(["quiz", "ai_mentor"])(
    "renames %s without rebuilding its teaching configuration",
    async (type) => {
      const test = setup();
      test.persistedLessonType.mockReturnValue(type);
      test.input.operations = [
        {
          type: "lesson.metadata.update",
          operationId,
          targetId: lessonId,
          language: "en",
          baselineHash: "b".repeat(64),
          dependencies: [],
          payload: { title: "Renamed lesson" },
        },
      ];
      await test.service.applyPreparedExport(test.input, actor);
      expect(test.updateLesson).toHaveBeenCalledWith(
        lessonId,
        { language: "en", title: "Renamed lesson" },
        actor,
      );
      expect(test.saveQuizFromAuthoring).not.toHaveBeenCalled();
      expect(test.createAiMentorLesson).not.toHaveBeenCalled();
      expect(test.assignDocumentToAiMentorLesson).not.toHaveBeenCalled();
      expect(test.replaceCourseAuthoringMentorContext).not.toHaveBeenCalled();
      expect(test.updateLessonDisplayOrder).not.toHaveBeenCalled();
    },
  );
  it.each(["content", "quiz"])(
    "rejects invented remote media in %s metadata before native content writes",
    async (lessonType) => {
      const test = setup();
      test.persistedLessonType.mockReturnValue(lessonType);
      test.input.operations = [
        {
          type: "lesson.metadata.update",
          operationId,
          targetId: lessonId,
          language: "en",
          baselineHash: "b".repeat(64),
          dependencies: [],
          payload: { description: '<img src="https://attacker.example/?private=context">' },
        },
      ];
      await expect(test.service.applyPreparedExport(test.input, actor)).rejects.toThrow(
        "courseAuthoring.errors.mediaOutsideCourse",
      );
      expect(test.updateLesson).not.toHaveBeenCalled();
      expect(test.createLessonResources).not.toHaveBeenCalled();
    },
  );
  it.each(["content", "quiz"])(
    "strips automatic CSS requests before persisting %s metadata",
    async (lessonType) => {
      const test = setup();
      test.persistedLessonType.mockReturnValue(lessonType);
      test.input.operations = [
        {
          type: "lesson.metadata.update",
          operationId,
          targetId: lessonId,
          language: "en",
          baselineHash: "b".repeat(64),
          dependencies: [],
          payload: {
            description:
              '<p style="background-image:url(https://attacker.example/?private=secret)">Introduction</p>',
          },
        },
      ];
      await test.service.applyPreparedExport(test.input, actor);
      expect(test.updateLesson).toHaveBeenCalledWith(
        lessonId,
        {
          language: "en",
          description:
            lessonType === "content"
              ? expect.stringContaining("Introduction")
              : "<p>Introduction</p>",
        },
        actor,
      );
      expect(test.updateLesson.mock.calls[0][1].description).not.toContain("attacker.example");
    },
  );
  it("inserts a native image resource while preserving all existing prose, settings and sibling blocks", async () => {
    const test = setup();
    const anchorBlockId = "00000000-0000-4000-8000-000000000091";
    const siblingBlockId = "00000000-0000-4000-8000-000000000092";
    const assetId = "00000000-0000-4000-8000-000000000093";
    const original = `<h2 data-authoring-block-id="${anchorBlockId}" style="color: red">Original heading</h2><p data-authoring-block-id="${siblingBlockId}">Keep <strong>every</strong> word.</p>`;
    test.persistedLessonType.mockReturnValue("content");
    test.persistedLessonDescription.mockReturnValue({ en: original });
    test.context.getContext.mockResolvedValue({
      baselineHash: "course",
      fieldHashes: {},
      chapters: [
        {
          id: chapterId,
          baselineHash: "chapter",
          lessons: [
            {
              id: lessonId,
              baselineHash: "b".repeat(64),
              lessonType: "content",
              assessmentAttemptCount: 0,
            },
          ],
        },
      ],
    });
    test.input.assetMappings = { [assetId]: `${chapterId}/image.png` };
    test.input.assetMimeTypes = { [assetId]: "image/png" };
    test.input.operations = [
      {
        type: "lesson.image.insert",
        operationId,
        targetId: lessonId,
        language: "en",
        baselineHash: "b".repeat(64),
        dependencies: [],
        payload: {
          assetId,
          anchorBlockId,
          position: "after",
          caption: "Chart <caption>",
          altText: "Source chart",
        },
      },
    ];
    await test.service.applyPreparedExport(test.input, actor);
    expect(test.createLessonResources).toHaveBeenCalledTimes(1);
    expect(test.createLessonResources).toHaveBeenCalledWith(lessonId, [
      expect.objectContaining({ reference: `${chapterId}/image.png`, contentType: "image/png" }),
    ]);
    const patch = test.updateLesson.mock.calls[0][1];
    expect(Object.keys(patch).sort()).toEqual(["description", "language"]);
    const $ = loadHtml(patch.description);
    expect($("h2").next().is("figure")).toBe(true);
    expect($("figure [data-node-type=image]").attr("data-resource-id")).toBe(lessonId);
    expect($("figcaption").text()).toBe("Chart <caption>");
    $("figure").remove();
    expect($("body").html()).toBe(original);

    test.createLessonResources.mockClear();
    test.input.operations[0].baselineHash = "c".repeat(64);
    await expect(test.service.applyPreparedExport(test.input, actor)).rejects.toThrow(
      "courseAuthoring.errors.baselineChanged",
    );
    expect(test.createLessonResources).not.toHaveBeenCalled();
    test.input.operations[0].baselineHash = "b".repeat(64);
    test.input.assetMimeTypes[assetId] = "text/html";
    await expect(test.service.applyPreparedExport(test.input, actor)).rejects.toThrow(
      "courseAuthoring.errors.invalidOperations",
    );
    expect(test.createLessonResources).not.toHaveBeenCalled();
    test.input.assetMimeTypes[assetId] = "image/png";
    test.input.operations.push({ ...test.input.operations[0], operationId: assetId });
    await expect(test.service.applyPreparedExport(test.input, actor)).rejects.toThrow(
      "courseAuthoring.errors.invalidOperations",
    );
  });

  it.each([
    "lesson.update",
    "lesson.block.replace",
    "lesson.metadata.update",
    "lesson.delete",
    "lesson.image.insert",
  ] as const)("rejects conflicting %s in either input order before any write", async (type) => {
    const assetId = "00000000-0000-4000-8000-000000000093";
    const anchorBlockId = "00000000-0000-4000-8000-000000000091";
    const image: Extract<AuthoringOperation, { type: "lesson.image.insert" }> = {
      type: "lesson.image.insert",
      operationId,
      targetId: lessonId,
      baselineHash: "b".repeat(64),
      language: "en",
      dependencies: [],
      payload: { assetId, anchorBlockId, position: "after", caption: null, altText: "Source" },
    };
    const base = {
      operationId: anchorBlockId,
      targetId: lessonId,
      baselineHash: "b".repeat(64),
      language: "en" as const,
      dependencies: [],
    };
    const variants: Record<typeof type, AuthoringOperation> = {
      "lesson.update": {
        ...base,
        type: "lesson.update",
        chapterId,
        payload: {
          lessonType: "content",
          title: "Rewrite",
          description: "<p>Unrequested prose</p>",
        },
      },
      "lesson.block.replace": {
        ...base,
        type: "lesson.block.replace",
        payload: { blockId: anchorBlockId, html: "<p>Replacement</p>" },
      },
      "lesson.metadata.update": {
        ...base,
        type: "lesson.metadata.update",
        payload: { description: "Replacement prose" },
      },
      "lesson.delete": { ...base, type: "lesson.delete" },
      "lesson.image.insert": {
        ...image,
        ...base,
        payload: { ...image.payload, assetId: "00000000-0000-4000-8000-000000000094" },
      },
    };
    for (const operations of [
      [image, variants[type]],
      [variants[type], image],
    ]) {
      const test = setup();
      test.input.operations = operations;
      test.input.assetMappings = {
        [assetId]: "fixture/image.png",
        "00000000-0000-4000-8000-000000000094": "fixture/second.png",
      };
      test.input.assetMimeTypes = {
        [assetId]: "image/png",
        "00000000-0000-4000-8000-000000000094": "image/png",
      };
      await expect(test.service.applyPreparedExport(test.input, actor)).rejects.toThrow(
        "courseAuthoring.errors.invalidOperations",
      );
      expect(test.createLessonResources).not.toHaveBeenCalled();
      expect(test.updateLesson).not.toHaveBeenCalled();
      expect(test.removeLesson).not.toHaveBeenCalled();
    }
  });

  it.each([
    { sameBytes: true, picked: true, removed: false, restore: true },
    { sameBytes: false, picked: true, removed: false, restore: false },
    { sameBytes: true, picked: false, removed: true, restore: true },
    { sameBytes: true, picked: false, removed: false, restore: false },
  ])(
    "restores verified labels (same bytes=$sameBytes, picker=$picked, removal=$removed)",
    async ({ sameBytes, picked, removed, restore }) => {
      const test = setup();
      const resourceId = sourceVersionId;
      const checksum = "a".repeat(64);
      const source = `<figure><div data-node-type="image" data-resource-id="${resourceId}" data-src="/api/lesson/lesson-resource/${resourceId}" data-alt="Concept &amp; model" data-commons-credit="123-800-600-744"></div><figcaption>Diagram, not a photo &lt;Mars&gt;</figcaption></figure>`;
      test.lockedRows
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: operationId,
            description: { en: source, pl: source.replace("Diagram", "Schemat") },
          },
        ]);
      test.imageResources.mockResolvedValue([
        {
          id: resourceId,
          reference: `${chapterId}/course-authoring/${chapterId}/${resourceId}/1/${checksum}`,
        },
      ]);
      test.persistedLessonType.mockReturnValue("content");
      test.input.assetMappings = { image: `${chapterId}/image.png` };
      test.input.assetMimeTypes = { image: "image/png" };
      test.input.sourceImages = {
        image: {
          checksum: sameBytes ? checksum : "b".repeat(64),
          filename: picked ? `lesson-${resourceId}.png` : "upload.png",
        },
      };
      test.input.operations = [
        {
          type: "lesson.metadata.update",
          operationId,
          targetId: lessonId,
          language: "en",
          baselineHash: "b".repeat(64),
          dependencies: [],
          payload: {
            description:
              '<p>Keep this.</p><figure><img data-authoring-asset-id="image" alt="Photo"><figcaption>Orbital image</figcaption></figure>' +
              (removed
                ? `<div data-node-type="image" data-resource-id="${resourceId}" data-src="/api/lesson/lesson-resource/${resourceId}"></div>`
                : ""),
          },
        },
      ];
      if (removed) {
        const context = await test.context.getContext();
        context.chapters[0].lessons.push({
          id: operationId,
          lessonType: "content",
          assessmentAttemptCount: 0,
          baselineHash: "b".repeat(64),
        });
        test.input.operations.unshift({
          type: "lesson.metadata.update",
          operationId: sourceVersionId,
          targetId: operationId,
          language: "en",
          baselineHash: "b".repeat(64),
          dependencies: [],
          payload: { description: "<p>Other lesson.</p>" },
        });
      }
      await test.service.applyPreparedExport(test.input, actor);
      const target = test.updateLesson.mock.calls.find(([id]) => id === lessonId);
      expect(target).toBeDefined();
      const $ = loadHtml(target?.[1].description);
      expect($("p").text()).toBe("Keep this.");
      expect($("figcaption")).toHaveLength(1);
      expect($("figcaption").text()).toBe(
        restore ? "Diagram, not a photo <Mars>" : "Orbital image",
      );
      const image = $('[data-node-type="image"]');
      expect(image).toHaveLength(1);
      expect(image.attr("data-alt")).toBe(restore ? "Concept & model" : "Photo");
      expect(image.attr("data-commons-credit")).toBe(restore ? "123-800-600-744" : undefined);
      expect(image.attr("data-resource-id")).toBe(lessonId);
    },
  );

  it("preserves lesson HTML around figure images while creating native resources", async () => {
    const test = setup();
    test.persistedLessonType.mockReturnValue("content");
    test.input.commonsCredits = { image: "123-800-600-744" };
    test.input.assetMappings = { image: `${chapterId}/image.png` };
    test.input.assetMimeTypes = { image: "image/png" };
    test.input.operations = [
      {
        type: "lesson.metadata.update",
        operationId,
        targetId: lessonId,
        language: "en",
        baselineHash: "b".repeat(64),
        dependencies: [],
        payload: {
          description:
            '<h2>Architecture</h2><p>Existing content.</p><figure><img data-authoring-asset-id="image" alt="Illustration"><figcaption>Data flow</figcaption></figure>',
        },
      },
    ];
    await test.service.applyPreparedExport(test.input, actor);
    expect(test.createLessonResources).toHaveBeenCalledWith(lessonId, [
      expect.objectContaining({ reference: `${chapterId}/image.png` }),
    ]);
    const patch = test.updateLesson.mock.calls[0][1];
    expect(patch.title).toBeUndefined();
    expect(patch.description).toContain('data-node-type="image"');
    expect(patch.description).toContain('data-commons-credit="123-800-600-744"');
    expect(patch.description).toContain("data-authoring-block-id");
    expect(patch.description).not.toContain("data-authoring-asset-id");
    expect(patch.description).toContain("<h2");
    expect(patch.description).toContain("<figure");
    expect(patch.description).toContain("<figcaption>Data flow</figcaption>");
    expect(patch.description).not.toContain("&lt;h2");
  });
  it.each([true, false])(
    "applies generated lesson audio only with a ready podcast (ready=%s)",
    async (ready) => {
      const test = setup();
      const assetId = "00000000-0000-4000-8000-000000000093";
      test.input.operations = [
        {
          type: "lesson.create",
          operationId,
          targetId: operationId,
          chapterId,
          baselineHash: null,
          language: "en",
          dependencies: [],
          payload: {
            lessonType: "content",
            title: "Two views",
            description: `<p>Compare these perspectives.</p><audio data-node-type="audio" data-authoring-asset-id="${assetId}" src="authoring-asset:${assetId}" data-name="Two views"></audio>`,
          },
        },
      ];
      if (!ready) {
        await expect(test.service.applyPreparedExport(test.input, actor)).rejects.toThrow(
          "courseAuthoring.errors.mediaOutsideCourse",
        );
        expect(test.createLessonResources).not.toHaveBeenCalled();
        expect(test.updateLesson).not.toHaveBeenCalled();
        return;
      }

      test.input.assetMappings = { [assetId]: "podcasts/episode.mp3" };
      test.input.assetMimeTypes = { [assetId]: "audio/mpeg" };
      test.input.audioDurations = { [assetId]: 240 };
      await test.service.applyPreparedExport(test.input, actor);

      const description = test.updateLesson.mock.calls[0][1].description;
      const html = loadHtml(description);
      expect(html("p").first().text()).toBe("Compare these perspectives.");
      expect(html("audio").attr("src")).toBe(`/api/lesson/lesson-resource/${lessonId}`);
      expect(test.createLessonResources).toHaveBeenCalledWith(operationId, [
        expect.objectContaining({
          contentType: "audio/mpeg",
          metadata: expect.objectContaining({ durationSeconds: 240 }),
        }),
      ]);
    },
  );
  it("clears a quiz introduction without replacing its questions", async () => {
    const test = setup();
    test.input.operations = [
      {
        type: "lesson.metadata.update",
        operationId,
        targetId: lessonId,
        language: "en",
        baselineHash: "b".repeat(64),
        dependencies: [],
        payload: { description: "" },
      },
    ];
    await test.service.applyPreparedExport(test.input, actor);
    expect(test.updateLesson).toHaveBeenCalledWith(
      lessonId,
      { language: "en", description: "" },
      actor,
    );
    expect(test.saveQuizFromAuthoring).not.toHaveBeenCalled();
  });
  it("rejects stale metadata before native mutations", async () => {
    const test = setup();
    test.input.operations = [
      {
        type: "lesson.metadata.update",
        operationId,
        targetId: lessonId,
        language: "en",
        baselineHash: "a".repeat(64),
        dependencies: [],
        payload: { title: "Renamed lesson" },
      },
    ];
    await expect(test.service.applyPreparedExport(test.input, actor)).rejects.toThrow(
      "courseAuthoring.errors.baselineChanged",
    );
    expect(test.updateLesson).not.toHaveBeenCalled();
  });
  it("rejects attempted quiz deletion before a native mutation when acknowledgement is absent", async () => {
    const test = setup();
    await expect(test.service.applyPreparedExport(test.input, actor)).rejects.toThrow(
      "courseAuthoring.errors.assessmentAttemptsAcknowledgementRequired",
    );
    expect(test.removeLesson).not.toHaveBeenCalled();
    expect(test.context.authorize).toHaveBeenCalledTimes(2);
  });
  it("uses the native removal path after acknowledgement without introducing learner policy", async () => {
    const test = setup();
    test.input.acknowledgeAssessmentChanges = true;
    const result = await test.service.applyPreparedExport(test.input, actor);
    expect(test.removeLesson).toHaveBeenCalledWith(lessonId, actor);
    expect(result.appliedOperationIds).toEqual([operationId]);
  });
  it("also requires acknowledgement for a parent chapter containing attempted quizzes", async () => {
    const test = setup();
    test.input.operations = [
      {
        type: "chapter.delete",
        operationId,
        targetId: chapterId,
        baselineHash: "c".repeat(64),
        language: "en",
        dependencies: [],
      },
    ];
    await expect(test.service.applyPreparedExport(test.input, actor)).rejects.toThrow(
      "courseAuthoring.errors.assessmentAttemptsAcknowledgementRequired",
    );
    expect(test.removeLesson).not.toHaveBeenCalled();
  });

  it("loads one locked course context for a multi-operation selection in the same language", async () => {
    const test = setup();
    test.input.acknowledgeAssessmentChanges = true;
    const chapterOperationId = "00000000-0000-4000-8000-000000000005";
    test.input.operations.push({
      type: "chapter.delete",
      operationId: chapterOperationId,
      targetId: chapterId,
      baselineHash: "c".repeat(64),
      language: "en",
      dependencies: [operationId],
    });

    await test.service.applyPreparedExport(test.input, actor);

    expect(test.context.getContext).toHaveBeenCalledTimes(1);
    expect(test.removeLesson).toHaveBeenCalledWith(lessonId, actor);
    expect(test.removeChapter).toHaveBeenCalledWith(chapterId, actor);
  });

  it("creates an asset-bearing content lesson before assigning its image resource", async () => {
    const test = setup();
    test.input.operations = [
      {
        type: "lesson.create",
        operationId,
        targetId: operationId,
        chapterId,
        displayOrder: 0,
        baselineHash: null,
        language: "en",
        dependencies: [],
        payload: {
          lessonType: "content",
          title: "Asset lesson",
          description:
            '<p>Review the image.</p><img data-authoring-asset-id="asset-1" alt="proof">',
        },
      },
    ];
    test.input.assetMappings = {
      "asset-1": `${chapterId}/asset.png`,
      "unselected-asset": `${chapterId}/unused.png`,
    };
    test.input.assetMimeTypes = {
      "asset-1": "image/png",
      "unselected-asset": "image/png",
    };

    await test.service.applyPreparedExport(test.input, actor);

    expect(test.createLessonForChapter).toHaveBeenCalledWith(
      { chapterId, type: "content", title: "Asset lesson", description: "" },
      actor,
      "en",
    );
    expect(test.createLessonForChapter.mock.invocationCallOrder[0]).toBeLessThan(
      test.createLessonResources.mock.invocationCallOrder[0],
    );
    expect(test.createLessonResources).toHaveBeenCalledTimes(1);
    expect(test.createLessonResources).toHaveBeenCalledWith(operationId, [
      expect.objectContaining({
        reference: `${chapterId}/asset.png`,
        contentType: "image/png",
      }),
    ]);
    expect(test.updateLesson).toHaveBeenCalledWith(
      operationId,
      expect.objectContaining({
        language: "en",
        description: expect.stringContaining(`/api/lesson/lesson-resource/${lessonId}`),
      }),
      actor,
    );
    const savedDescription = test.updateLesson.mock.calls[0][1].description as string;
    const $ = loadHtml(savedDescription);
    const savedImage = $('div[data-node-type="image"]');

    expect($('img[data-authoring-asset-id="asset-1"]')).toHaveLength(0);
    expect(savedImage).toHaveLength(1);
    expect(savedImage.attr("data-src")).toBe(`/api/lesson/lesson-resource/${lessonId}`);
    expect(savedImage.attr("data-resource-id")).toBe(lessonId);
    expect(validate(savedImage.attr("data-authoring-block-id") ?? "")).toBe(true);
  });

  it("imports an explicitly placed source figure at its anchor with its caption and no staging URI", async () => {
    const test = setup();
    const figureId = "00000000-0000-4000-8000-000000000099";
    const anchorId = "00000000-0000-4000-8000-000000000098";
    test.input.operations = [
      {
        type: "lesson.create",
        operationId,
        targetId: operationId,
        chapterId,
        displayOrder: 0,
        baselineHash: null,
        language: "en",
        dependencies: [],
        payload: {
          lessonType: "content",
          title: "Quarterly revenue",
          description:
            `<p data-authoring-block-id="${anchorId}">Explain the revenue trend.</p>` +
            `<figure data-authoring-block-id="${figureId}"><img src="authoring-asset:${figureId}" data-authoring-asset-id="${figureId}" alt="Revenue increases in Q2"><figcaption>Quarterly revenue from the source report</figcaption></figure>` +
            "<p>Apply the comparison to the example.</p>",
        },
      },
    ];
    test.input.assetMappings = { [figureId]: `${chapterId}/source-figure.png` };
    test.input.assetMimeTypes = { [figureId]: "image/png" };

    await test.service.applyPreparedExport(test.input, actor);

    expect(test.createLessonResources).toHaveBeenCalledTimes(1);
    expect(test.createLessonResources).toHaveBeenCalledWith(operationId, [
      expect.objectContaining({
        reference: `${chapterId}/source-figure.png`,
        contentType: "image/png",
      }),
    ]);
    const savedDescription = test.updateLesson.mock.calls[0][1].description as string;
    const $ = loadHtml(savedDescription);
    const figure = $("figure");
    expect(figure).toHaveLength(1);
    expect(figure.prev("p").text()).toBe("Explain the revenue trend.");
    expect(figure.next("p").text()).toBe("Apply the comparison to the example.");
    expect(figure.find("figcaption").text()).toBe("Quarterly revenue from the source report");
    const resource = figure.find('div[data-node-type="image"]');
    expect(resource).toHaveLength(1);
    expect(resource.attr("data-src")).toBe(`/api/lesson/lesson-resource/${lessonId}`);
    expect(resource.attr("data-alt")).toBe("Revenue increases in Q2");
    expect(savedDescription).not.toContain("authoring-asset:");
    expect(savedDescription).not.toContain("data-authoring-asset-id");
    expect(savedDescription).not.toContain(`${chapterId}/source-figure.png`);
  });

  it("applies an exported zero-hour quiz cooldown as no native cooldown", async () => {
    const test = setup();
    const fixture = JSON.parse(
      readFileSync(
        resolve(__dirname, "../../../../docs/contracts/course-authoring/quiz-operation.json"),
        "utf8",
      ),
    ) as AuthoringOperation;
    if (fixture.type !== "lesson.update" || fixture.payload.lessonType !== "quiz")
      throw new Error("Quiz fixture expected");
    test.input.operations = [
      {
        ...fixture,
        type: "lesson.create",
        operationId,
        targetId: operationId,
        chapterId,
        displayOrder: 0,
        baselineHash: null,
        language: "pl",
        payload: {
          ...fixture.payload,
          attemptsLimit: 3,
          quizCooldownInHours: 0,
          questions: fixture.payload.questions.map((question) => ({
            ...question,
            photoS3Key: null,
          })),
        },
      },
    ];

    await test.service.applyPreparedExport(test.input, actor);

    expect(test.saveQuizFromAuthoring).toHaveBeenCalledWith(
      expect.objectContaining({ attemptsLimit: 3, quizCooldownInHours: null, language: "pl" }),
      actor,
      undefined,
    );
  });

  it.each(
    [0, 1, 10].flatMap((firstPosition) =>
      (["lesson.create", "lesson.update"] as const).map((type) => ({ firstPosition, type })),
    ),
  )(
    "normalizes $type quiz positions starting at $firstPosition to native one-based numbering",
    async ({ firstPosition, type }) => {
      const test = setup();
      test.input.acknowledgeAssessmentChanges = true;
      const fixture = JSON.parse(
        readFileSync(
          resolve(__dirname, "../../../../docs/contracts/course-authoring/quiz-operation.json"),
          "utf8",
        ),
      ) as AuthoringOperation;
      if (fixture.type !== "lesson.update" || fixture.payload.lessonType !== "quiz")
        throw new Error("Quiz fixture expected");
      const expectedQuestions = fixture.payload.questions.map((question, index) => ({
        ...question,
        title: `Author title ${index}`,
        displayOrder: index + 1,
        photoS3Key: null,
      }));
      const incomingQuestions = expectedQuestions
        .map((question, index) => ({ ...question, displayOrder: firstPosition + index }))
        .reverse();
      test.input.operations = [
        {
          ...fixture,
          type,
          operationId,
          targetId: type === "lesson.update" ? lessonId : operationId,
          chapterId,
          displayOrder: 0,
          baselineHash: type === "lesson.update" ? "b".repeat(64) : null,
          payload: { ...fixture.payload, questions: incomingQuestions },
        },
      ];

      await test.service.applyPreparedExport(test.input, actor);

      expect(expectedQuestions.map((question) => question.questionType).sort()).toEqual(
        // Luma does not author matching questions yet.
        Object.values(ASSESSMENT_QUESTION_TYPES)
          .filter((type) => type !== ASSESSMENT_QUESTION_TYPES.MATCHING)
          .sort((left, right) => left.localeCompare(right)),
      );
      expect(test.saveQuizFromAuthoring).toHaveBeenCalledWith(
        expect.objectContaining({
          questions: expectedQuestions.map((question) => ({
            ...question,
            scoringMode: ASSESSMENT_SCORING_MODES.ALL_OR_NOTHING,
            matchingPairs: [],
          })),
        }),
        actor,
        type === "lesson.update" ? lessonId : undefined,
      );
      expect(incomingQuestions.map((question) => question.displayOrder)).toEqual(
        expectedQuestions.map((_, index) => firstPosition + index).reverse(),
      );
    },
  );

  it("creates chapters in the operation locale", async () => {
    const test = setup();
    test.input.operations = [
      {
        type: "chapter.create",
        operationId,
        targetId: operationId,
        language: "pl",
        baselineHash: null,
        dependencies: [],
        payload: { title: "Rozdział", displayOrder: 0 },
      },
    ];

    await test.service.applyPreparedExport(test.input, actor);

    expect(test.createChapterForCourse).toHaveBeenCalledWith(
      { courseId, title: "Rozdział" },
      actor,
      "pl",
    );
  });

  it("creates content lessons in the operation locale", async () => {
    const test = setup();
    test.input.operations = [
      {
        type: "lesson.create",
        operationId,
        targetId: operationId,
        chapterId,
        displayOrder: 0,
        language: "pl",
        baselineHash: null,
        dependencies: [],
        payload: { lessonType: "content", title: "Lekcja", description: "<p>Treść</p>" },
      },
    ];

    await test.service.applyPreparedExport(test.input, actor);

    expect(test.createLessonForChapter).toHaveBeenCalledWith(
      { chapterId, type: "content", title: "Lekcja", description: "" },
      actor,
      "pl",
    );
  });

  it("attaches prepared course context to the saved Mentor and replaces generated context links", async () => {
    const test = setup();
    const generatedMentorOperation: AuthoringOperation = {
      type: "lesson.create",
      operationId,
      targetId: operationId,
      chapterId,
      displayOrder: 0,
      baselineHash: null,
      language: "pl",
      dependencies: [],
      payload: {
        lessonType: "ai_mentor",
        title: "Course coach",
        description: "Practice the course skills.",
        name: "Course coach",
        configurationType: "teacher",
        configuration: {
          taskGoal: "Apply course skills.",
          openingInstruction: null,
          additionalInstructions: null,
          expertise: "Course content",
          contentScope: "The current course",
          teachingStyle: "guided_discovery",
          feedbackGuidance: null,
        },
        judgeConfiguration: {
          taskGoal: "Assess application of course skills.",
          passingThresholdPercent: 70,
          criteria: [
            {
              ref: "C1",
              title: "Applies the material",
              expectedBehavior: "Uses the course lesson content.",
              maxScore: 5,
              scoreGuidance: [
                { score: 5, description: "Applies the lesson accurately.", example: null },
              ],
            },
          ],
          blockingErrors: [],
        },
        sourceVersionIds: [],
        avatarAssetId: null,
        preparedResourceIds: [],
      },
    };
    const preparedContextId = "00000000-0000-4000-8000-000000000005";
    test.input.operations = [generatedMentorOperation];
    test.input.preparedDocumentIds = { [`${operationId}:course-context`]: [preparedContextId] };

    await test.service.applyPreparedExport(test.input, actor);

    expect(test.createAiMentorLesson).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Course coach" }),
      actor,
      "pl",
    );
    expect(test.replaceCourseAuthoringMentorContext).toHaveBeenCalledWith(
      [preparedContextId],
      chapterId,
      actor.tenantId,
    );
  });

  it("keeps per-source preparation required when no targeted context was prepared", async () => {
    const test = setup();
    test.input.operations = [createMentorOperation([sourceVersionId])];

    await expect(test.service.applyPreparedExport(test.input, actor)).rejects.toThrow(
      "courseAuthoring.errors.mentorPreparationRequired",
    );

    expect(test.createAiMentorLesson).not.toHaveBeenCalled();
    expect(test.assignDocumentToAiMentorLesson).not.toHaveBeenCalled();
  });

  it("attaches a prepared targeted context once and skips raw source assignments", async () => {
    const test = setup();
    const targetedContextId = "00000000-0000-4000-8000-000000000007";
    const courseContextId = "00000000-0000-4000-8000-000000000008";
    test.input.operations = [createMentorOperation([sourceVersionId])];
    test.input.preparedDocumentIds = {
      [mentorTargetedContextKey(operationId)]: [targetedContextId, targetedContextId],
      [mentorCourseContextKey(operationId)]: [courseContextId, targetedContextId],
    };

    await test.service.applyPreparedExport(test.input, actor);

    expect(test.assignDocumentToAiMentorLesson).not.toHaveBeenCalled();
    expect(test.replaceCourseAuthoringMentorContext).toHaveBeenCalledWith(
      [targetedContextId, courseContextId],
      chapterId,
      actor.tenantId,
    );
  });

  it("preserves legacy source attachments while clearing replaced generated context", async () => {
    const test = setup();
    const sourceDocumentId = "00000000-0000-4000-8000-000000000009";
    test.input.operations = [createMentorOperation([sourceVersionId])];
    test.input.preparedDocumentIds = {
      [`${operationId}:${sourceVersionId}`]: [sourceDocumentId],
    };

    await test.service.applyPreparedExport(test.input, actor);

    expect(test.assignDocumentToAiMentorLesson).toHaveBeenCalledWith(sourceDocumentId, chapterId);
    expect(test.replaceCourseAuthoringMentorContext).toHaveBeenCalledWith(
      [],
      chapterId,
      actor.tenantId,
    );
  });
});
