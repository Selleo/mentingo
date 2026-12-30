import { createHash } from "node:crypto";

import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { COURSE_STATUSES, PERMISSIONS, planCourseAuthoringOrder } from "@repo/shared";
import { FormatRegistry } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { PgDialect } from "drizzle-orm/pg-core";
import { validate as isUuid } from "uuid";

import { CourseAuthoringContextService } from "./course-authoring-context.service";
import { quizPayload } from "./schema/course-authoring-operations.schema";

import type { DatabasePg } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { FileService } from "src/file/file.service";
import type { AiJudgeConfigurationService } from "src/lesson/ai-judge-configuration/ai-judge-configuration.service";
import type { AiMentorConfigurationService } from "src/lesson/ai-mentor-configuration/services/ai-mentor-configuration.service";
import type { AdminLessonService } from "src/lesson/services/adminLesson.service";
import type { LocalizationService } from "src/localization/localization.service";
import type { PermissionsService } from "src/permissions/permissions.service";
import type { QuizAuthoringService } from "src/quiz/services/quiz-authoring.service";

describe("CourseAuthoringContextService authorization", () => {
  const validateAccess = jest.fn();
  const getUserAccess = jest.fn();
  const service = new CourseAuthoringContextService(
    {} as DatabasePg,
    { validateAccess } as unknown as AdminLessonService,
    {} as LocalizationService,
    { getUserAccess } as unknown as PermissionsService,
    {} as QuizAuthoringService,
    {} as AiMentorConfigurationService,
    {} as AiJudgeConfigurationService,
    { tenantPalette: jest.fn().mockResolvedValue([]) } as never,
    { canWriteCourseContent: jest.fn().mockResolvedValue(true) } as never,
    {} as FileService,
  );
  const actor: CurrentUserType = {
    userId: "00000000-0000-4000-8000-000000000001",
    tenantId: "00000000-0000-4000-8000-000000000002",
    email: "author@example.test",
    roleSlugs: [],
    permissions: [PERMISSIONS.COURSE_AI_GENERATION],
  };

  beforeEach(() => {
    validateAccess.mockReset();
    getUserAccess.mockReset().mockResolvedValue({ permissions: actor.permissions, roleSlugs: [] });
  });

  it("denies cover reads before resolving storage when editing is forbidden", async () => {
    validateAccess.mockRejectedValueOnce(new ForbiddenException());
    await expect(service.readCover(actor.userId, actor)).rejects.toThrow(ForbiddenException);
  });

  it("does not allow course editing permission alone to grant AI access", async () => {
    getUserAccess.mockResolvedValue({ permissions: [PERMISSIONS.COURSE_UPDATE], roleSlugs: [] });
    await expect(
      service.authorize(actor.userId, { ...actor, permissions: [PERMISSIONS.COURSE_UPDATE] }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(validateAccess).not.toHaveBeenCalled();
  });

  it("checks current course access even when generation is permitted", async () => {
    validateAccess.mockRejectedValue(new ForbiddenException());
    await expect(service.authorize(actor.userId, actor)).rejects.toBeInstanceOf(ForbiddenException);
    expect(validateAccess).toHaveBeenCalledWith("course", actor, actor.userId);
  });

  it("does not cache authorization between commands", async () => {
    validateAccess.mockResolvedValueOnce(true).mockRejectedValueOnce(new ForbiddenException());
    await service.authorize(actor.userId, actor);
    await expect(service.authorize(actor.userId, actor)).rejects.toBeInstanceOf(ForbiddenException);
    expect(validateAccess).toHaveBeenCalledTimes(2);
  });
});

describe("CourseAuthoringContextService legacy block preparation", () => {
  it("assigns IDs under a row lock without routing through a learner-facing mutation", async () => {
    const lock = jest.fn().mockResolvedValue([
      {
        id: "00000000-0000-4000-8000-000000000003",
        description: { en: "<p>Existing lesson</p>", pl: "<p>Polska treść</p>" },
      },
      { id: "00000000-0000-4000-8000-000000000004", description: { en: "Legacy plain text" } },
      { id: "00000000-0000-4000-8000-000000000006", description: { en: "" } },
    ]);
    const updateWhere = jest.fn().mockResolvedValue(undefined);
    const set = jest.fn().mockReturnValue({ where: updateWhere });
    const transaction = {
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          innerJoin: jest.fn().mockReturnValue({ where: jest.fn().mockReturnValue({ for: lock }) }),
        }),
      }),
      update: jest.fn().mockReturnValue({ set }),
    };
    const validateAccess = jest.fn().mockResolvedValue(undefined);
    const service = new CourseAuthoringContextService(
      {
        transaction: (callback: (db: typeof transaction) => Promise<void>) => callback(transaction),
      } as unknown as DatabasePg,
      { validateAccess } as unknown as AdminLessonService,
      {} as LocalizationService,
      {
        getUserAccess: jest
          .fn()
          .mockResolvedValue({ permissions: [PERMISSIONS.COURSE_AI_GENERATION], roleSlugs: [] }),
      } as unknown as PermissionsService,
      {} as QuizAuthoringService,
      {} as AiMentorConfigurationService,
      {} as AiJudgeConfigurationService,
      { tenantPalette: jest.fn().mockResolvedValue([]) } as never,
      { canWriteCourseContent: jest.fn().mockResolvedValue(true) } as never,
      {} as FileService,
    );
    await service.prepareBlockIdentities("00000000-0000-4000-8000-000000000005", "en", {
      userId: "00000000-0000-4000-8000-000000000001",
      tenantId: "00000000-0000-4000-8000-000000000002",
      email: "author@example.test",
      permissions: [PERMISSIONS.COURSE_AI_GENERATION],
      roleSlugs: [],
    });
    expect(lock).toHaveBeenCalledWith("update", expect.objectContaining({ of: expect.anything() }));
    expect(set).toHaveBeenCalledTimes(3);
    expect(Object.keys(set.mock.calls[0][0])).toEqual(["description"]);
    const dialect = new PgDialect();
    const prepared = set.mock.calls.map(
      ([values]) => dialect.sqlToQuery(values.description).params,
    );
    expect(JSON.stringify(prepared)).toContain("Legacy plain text");
    expect(JSON.stringify(prepared)).toContain("data-authoring-block-id");
    expect(JSON.stringify(prepared)).toContain("Existing lesson");
    expect(validateAccess).toHaveBeenCalledTimes(1);
  });
});

describe("CourseAuthoringContextService selected lesson details", () => {
  beforeAll(() => FormatRegistry.Set("uuid", isUuid));

  const courseId = "00000000-0000-4000-8000-000000000005";
  const chapterId = "00000000-0000-4000-8000-000000000006";
  const otherChapterId = "00000000-0000-4000-8000-000000000009";
  const selectedLessonId = "00000000-0000-4000-8000-000000000007";
  const unrelatedLessonId = "00000000-0000-4000-8000-000000000008";
  const actor: CurrentUserType = {
    userId: "00000000-0000-4000-8000-000000000001",
    tenantId: "00000000-0000-4000-8000-000000000002",
    email: "author@example.test",
    roleSlugs: [],
    permissions: [PERMISSIONS.COURSE_AI_GENERATION],
  };

  const makeQuery = <T>(rows: T[]) => {
    const builder: Record<string, jest.Mock | ((resolve: (value: T[]) => unknown) => unknown)> = {
      from: jest.fn(),
      innerJoin: jest.fn(),
      leftJoin: jest.fn(),
      where: jest.fn(),
      orderBy: jest.fn(),
      groupBy: jest.fn(),
    };
    for (const method of ["from", "innerJoin", "leftJoin", "where", "orderBy", "groupBy"])
      (builder[method] as jest.Mock).mockReturnValue(builder);
    builder.then = (resolve: (value: T[]) => unknown) => Promise.resolve(rows).then(resolve);
    return builder;
  };

  const createService = (rows: unknown[], access = actor.permissions) => {
    const select = jest.fn();
    for (const result of rows) select.mockReturnValueOnce(makeQuery(result as never[]));
    const quizAuthoring = {
      getQuizLessonForAuthoring: jest.fn().mockResolvedValue(null),
    } as unknown as QuizAuthoringService;
    const mentorConfigurations = { getConfiguration: jest.fn() };
    const judgeConfigurations = { getConfiguration: jest.fn() };
    const service = new CourseAuthoringContextService(
      { select } as unknown as DatabasePg,
      { validateAccess: jest.fn().mockResolvedValue(undefined) } as unknown as AdminLessonService,
      {
        getLocalizedSqlField: jest.fn().mockReturnValue("localized"),
      } as unknown as LocalizationService,
      {
        getUserAccess: jest.fn().mockResolvedValue({ permissions: access, roleSlugs: [] }),
      } as unknown as PermissionsService,
      quizAuthoring,
      mentorConfigurations as unknown as AiMentorConfigurationService,
      judgeConfigurations as unknown as AiJudgeConfigurationService,
      { tenantPalette: jest.fn().mockResolvedValue([]) } as never,
      { canWriteCourseContent: jest.fn().mockResolvedValue(true) } as never,
      {} as FileService,
    );
    return { service, select, quizAuthoring, mentorConfigurations, judgeConfigurations };
  };

  const selectedLesson = {
    id: selectedLessonId,
    chapterId,
    title: "Selected lesson",
    description: "<p>Selected content</p>",
    lessonType: "content",
    displayOrder: 1,
    authoringDisplayOrder: 0,
    updatedAt: "2026-09-17T00:00:00.000Z",
  };
  const parentChapter = {
    id: chapterId,
    title: "Parent chapter",
    displayOrder: 1,
    authoringDisplayOrder: 0,
  };

  it("reads only localized content lesson bodies for Mentor context", async () => {
    const contentLesson = {
      id: selectedLessonId,
      chapterId,
      chapterTitle: "Parent chapter",
      title: "Selected lesson",
      description: "<p>Selected content</p>",
    };
    const { service, select } = createService([[contentLesson]]);

    await expect(service.getMentorContextLessons(courseId, "en", actor)).resolves.toEqual([
      contentLesson,
    ]);
    expect(select).toHaveBeenCalledTimes(1);
  });

  it("rechecks course AI permission before reading Mentor context", async () => {
    const { service, select } = createService([], [PERMISSIONS.COURSE_UPDATE]);

    await expect(service.getMentorContextLessons(courseId, "en", actor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(select).not.toHaveBeenCalled();
  });

  it("returns only selected lesson detail and its parent identity", async () => {
    const { service, select } = createService([
      [{ id: courseId, availableLocales: ["en"] }],
      [selectedLesson],
      [parentChapter],
      [],
      [],
    ]);

    const result = await service.getSelectedLessonDetails(
      courseId,
      "en",
      [selectedLessonId],
      actor,
    );

    expect(result.chapters).toHaveLength(1);
    expect(result.chapters[0]).toMatchObject({
      id: chapterId,
      title: "Parent chapter",
      displayOrder: 0,
    });
    expect(result.chapters[0]?.lessons).toHaveLength(1);
    expect(result.chapters[0]?.lessons[0]).toMatchObject({
      id: selectedLessonId,
      description: "<p>Selected content</p>",
      lessonType: "content",
      displayOrder: 0,
    });
    expect(result.chapters[0]?.lessons[0]?.baselineHash).toMatch(/^[0-9a-f]{64}$/);
    const { authoringDisplayOrder: _ordinal, ...nativeLesson } = selectedLesson;
    const legacyBaseline = createHash("sha256").update(JSON.stringify(nativeLesson)).digest("hex");
    expect(result.chapters[0]?.lessons[0]?.baselineHash).not.toBe(legacyBaseline);
    expect(select).toHaveBeenCalledTimes(5);
  });

  it("preserves complete sibling ordinals when only later sparse-ranked rows are selected", async () => {
    const { service, select } = createService([
      [{ id: courseId, availableLocales: ["en"] }],
      [{ ...selectedLesson, displayOrder: 11, authoringDisplayOrder: 1 }],
      [{ ...parentChapter, displayOrder: 5, authoringDisplayOrder: 1 }],
      [],
      [],
    ]);
    const result = await service.getSelectedLessonDetails(
      courseId,
      "en",
      [selectedLessonId],
      actor,
    );
    expect(result.chapters[0].displayOrder).toBe(1);
    expect(result.chapters[0].lessons[0].displayOrder).toBe(1);

    const dialect = new PgDialect();
    const lessonOrdinal = dialect.sqlToQuery(select.mock.calls[1][0].authoringDisplayOrder).sql;
    const chapterOrdinal = dialect.sqlToQuery(select.mock.calls[2][0].authoringDisplayOrder).sql;
    expect(lessonOrdinal).toContain('from "lessons" as authoring_sibling_lesson');
    expect(lessonOrdinal).toContain(
      '"authoring_sibling_lesson"."chapter_id" = "lessons"."chapter_id"',
    );
    expect(lessonOrdinal).toContain('"authoring_sibling_lesson"."id" < "lessons"."id"');
    expect(chapterOrdinal).toContain('from "chapters" as authoring_sibling_chapter');
    expect(chapterOrdinal).toContain(
      '"authoring_sibling_chapter"."course_version_id" = "chapters"."course_version_id"',
    );
    expect(chapterOrdinal).toContain('"authoring_sibling_chapter"."id" < "chapters"."id"');
  });

  it("rejects a lesson that is outside the authorized course", async () => {
    const { service, select } = createService([[{ id: courseId, availableLocales: ["en"] }], []]);

    await expect(
      service.getSelectedLessonDetails(courseId, "en", [selectedLessonId], actor),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(select).toHaveBeenCalledTimes(2);
  });

  it("returns only supported quiz fields without stripping feedback from native questions", async () => {
    const quizLesson = { ...selectedLesson, lessonType: "quiz" };
    const { service, quizAuthoring } = createService([
      [{ id: courseId, availableLocales: ["en"] }],
      [quizLesson],
      [parentChapter],
      [],
      [],
    ]);
    const option = { id: actor.userId, displayOrder: 1, isCorrect: true, label: "Proposed" };
    const question = {
      id: otherChapterId,
      questionType: "single_choice",
      displayOrder: 1,
      maximumPoints: "1",
      gradingMode: "automatic",
      prompt: "",
      title: "What status does the date have?",
      description: null,
      photoS3Key: null,
      options: [
        option,
        { ...option, id: courseId, label: "Agreed", displayOrder: 2, isCorrect: false },
      ],
      trueFalseStatements: [],
      scaleOptions: [],
      openTextSettings: null,
      blanks: [],
      dragAndDropOptions: [],
    };
    const nativeQuestion = {
      ...question,
      scoringMode: "all_or_nothing",
      correctFeedback: "Check the notes.",
      incorrectFeedback: null,
      matchingPairs: [],
      options: question.options.map((answer) => ({ ...answer, feedback: "Compare the dates." })),
    };
    const original = structuredClone(nativeQuestion);
    quizAuthoring.getQuizLessonForAuthoring = jest.fn().mockResolvedValue({
      assessment: { passingScorePercentage: "70", maximumAttempts: null },
      questions: [nativeQuestion, { questionType: "matching" }],
    });

    const result = await service.getSelectedLessonDetails(
      courseId,
      "en",
      [selectedLessonId],
      actor,
    );
    const quiz = result.chapters[0]?.lessons[0]?.quiz;

    expect(quiz?.questions).toEqual([question]);
    expect(Value.Check(quizPayload, quiz)).toBe(true);
    expect(nativeQuestion).toEqual(original);
  });

  it("omits unrepresentable quiz detail when all questions are matching", async () => {
    const { service, quizAuthoring } = createService([
      [{ id: courseId, availableLocales: ["en"] }],
      [{ ...selectedLesson, lessonType: "quiz" }],
      [parentChapter],
      [],
      [],
    ]);
    quizAuthoring.getQuizLessonForAuthoring = jest.fn().mockResolvedValue({
      assessment: { passingScorePercentage: "70", maximumAttempts: null },
      questions: [{ questionType: "matching" }],
    });

    const result = await service.getSelectedLessonDetails(
      courseId,
      "en",
      [selectedLessonId],
      actor,
    );

    expect(result.chapters[0]?.lessons[0]).toMatchObject({ id: selectedLessonId });
    expect(result.chapters[0]?.lessons[0]?.quiz).toBeUndefined();
  });

  it("hydrates quiz and Mentor/Judge detail only for selected lessons", async () => {
    const quizLessonId = "00000000-0000-4000-8000-000000000010";
    const mentorLessonId = "00000000-0000-4000-8000-000000000011";
    const quizLesson = { ...selectedLesson, id: quizLessonId, lessonType: "quiz" };
    const mentorLesson = { ...selectedLesson, id: mentorLessonId, lessonType: "ai_mentor" };
    const { service, quizAuthoring, mentorConfigurations, judgeConfigurations } = createService([
      [{ id: courseId, availableLocales: ["en"] }],
      [quizLesson, mentorLesson],
      [parentChapter],
      [{ lessonId: quizLessonId, attemptCount: 2, cooldownHours: 4 }],
      [{ lessonId: mentorLessonId, configurationUpdatedAt: null, judgeUpdatedAt: null }],
    ]);
    quizAuthoring.getQuizLessonForAuthoring = jest.fn().mockResolvedValue({
      assessment: { passingScorePercentage: "80", maximumAttempts: 3 },
      questions: [{ id: "question" }],
    });
    mentorConfigurations.getConfiguration.mockResolvedValue({ type: "teacher" });
    judgeConfigurations.getConfiguration.mockResolvedValue(null);

    const result = await service.getSelectedLessonDetails(
      courseId,
      "en",
      [quizLessonId, mentorLessonId],
      actor,
    );

    expect(result.chapters[0]?.lessons[0]?.quiz).toMatchObject({
      thresholdScore: 80,
      attemptsLimit: 3,
      quizCooldownInHours: 4,
    });
    expect(result.chapters[0]?.lessons[1]?.mentorConfiguration).toEqual({ type: "teacher" });
    expect(result.chapters[0]?.lessons[1]?.judgeConfiguration).toBeNull();
    expect(quizAuthoring.getQuizLessonForAuthoring).toHaveBeenCalledTimes(1);
    expect(mentorConfigurations.getConfiguration).toHaveBeenCalledWith(mentorLessonId, actor, "en");
    expect(judgeConfigurations.getConfiguration).toHaveBeenCalledWith(mentorLessonId, actor, "en");
  });

  it("rechecks current AI generation access before reading selected detail", async () => {
    const { service, select } = createService([], [PERMISSIONS.COURSE_UPDATE]);

    await expect(
      service.getSelectedLessonDetails(courseId, "en", [selectedLessonId], actor),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(select).not.toHaveBeenCalled();
  });

  it("uses the same selected lesson baseline and detail shape as full context", async () => {
    const course = {
      id: courseId,
      status: COURSE_STATUSES.PRIVATE,
      title: "Course",
      description: "Description",
      availableLocales: ["en"],
      settings: {
        lessonSequenceEnabled: true,
        quizFeedbackEnabled: false,
        videoCompletionTrackingEnabled: true,
        certificateSignature: "internal/s3/key",
        certificateFontColor: "#123456",
        certificateValidity: null,
      },
      learningOutcomes: {},
      thumbnailS3Key: null,
    };
    const chapters = [
      { ...parentChapter, displayOrder: 3 },
      { id: otherChapterId, title: "Other", displayOrder: 5 },
    ];
    const lessons = [
      selectedLesson,
      {
        ...selectedLesson,
        id: unrelatedLessonId,
        chapterId: otherChapterId,
        title: "Other lesson",
      },
    ];
    const assessments: unknown[] = [];
    const mentorVersions: unknown[] = [];
    const full = createService([[course], chapters, lessons, assessments, mentorVersions]);
    const fullContext = await full.service.getContext(
      courseId,
      { language: "en", lessonIds: [selectedLessonId] },
      actor,
    );
    expect(fullContext.chapters.map((chapter) => chapter.displayOrder)).toEqual([0, 1]);
    expect(
      planCourseAuthoringOrder(
        [{ kind: "chapter", orderedIds: chapters.map((chapter) => chapter.id) }],
        [
          {
            type: "chapter.update",
            operationId: selectedLessonId,
            targetId: chapterId,
            dependencies: [],
            payload: { displayOrder: fullContext.chapters[0].displayOrder },
          },
        ],
      ),
    ).toEqual([]);
    expect(fullContext.chapters[0].lessons[0].displayOrder).toBe(0);
    expect(chapters.map((chapter) => chapter.displayOrder)).toEqual([3, 5]);
    expect(selectedLesson.displayOrder).toBe(1);
    expect(fullContext.course).toMatchObject({
      id: courseId,
      status: COURSE_STATUSES.PRIVATE,
      title: "Course",
      description: "Description",
      settings: {
        lessonSequenceEnabled: true,
        quizFeedbackEnabled: false,
        videoCompletionTrackingEnabled: true,
        certificateFontColor: "#123456",
        certificateValidity: null,
      },
    });
    expect(fullContext.course.settings).not.toHaveProperty("certificateSignature");
    expect(fullContext.course.allowedFields).toEqual(
      expect.arrayContaining([
        "lessonSequenceEnabled",
        "quizFeedbackEnabled",
        "certificateValidity",
        "orderedIds",
      ]),
    );
    const changedNativeRank = createService([
      [course],
      [{ ...chapters[0], displayOrder: 4 }, chapters[1]],
      lessons,
      assessments,
      mentorVersions,
    ]);
    const changedContext = await changedNativeRank.service.getContext(
      courseId,
      { language: "en", lessonIds: [selectedLessonId] },
      actor,
    );
    expect(changedContext.chapters[0].displayOrder).toBe(0);
    expect(changedContext.chapters[0].baselineHash).not.toBe(fullContext.chapters[0].baselineHash);
    expect(changedContext.baselineHash).not.toBe(fullContext.baselineHash);
    const selected = createService([
      [{ id: courseId, availableLocales: ["en"] }],
      [selectedLesson],
      [parentChapter],
      [],
      [],
    ]);
    const selectedContext = await selected.service.getSelectedLessonDetails(
      courseId,
      "en",
      [selectedLessonId],
      actor,
    );

    expect(selectedContext.chapters[0]?.lessons[0]).toEqual(
      fullContext.chapters[0]?.lessons.find((lesson) => lesson.id === selectedLessonId),
    );
  });
});
