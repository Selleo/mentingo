import { randomUUID } from "node:crypto";

import {
  ASSESSMENT_GRADING_MODES,
  ASSESSMENT_QUESTION_TYPES,
  COURSE_STATUSES,
  ENTITY_TYPES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import request from "supertest";

import { buildJsonbFieldWithMultipleEntries } from "src/common/helpers/sqlHelpers";
import { REPORT_VIEWS } from "src/report/constants/reports.constants";
import {
  assessmentQuestionBlankAnswerSets,
  assessmentQuestionBlanks,
  assessmentQuestionChoiceOptions,
  assessmentQuestionMatchingPairs,
  assessmentQuestions,
  assessmentQuestionTrueFalseStatements,
  assessments,
  chapters,
  courseLearningStates,
  courseVersionRevisions,
  courseVersions,
  lessons,
  resourceEntity,
  resources,
  studentLessonProgress,
} from "src/storage/schema";

import { createLessonFactory } from "../factory/lesson.factory";
import { createQuizAssessmentFactory } from "../factory/quiz-assessment.factory";
import { createResourceEntityFactory, createResourceFactory } from "../factory/resource.factory";

import { LESSON_PROGRESS_TABLES, createLessonProgressHelpers } from "./lesson-progress";

import type { SignedInUser } from "./course-enrollment";
import type { truncateTables } from "./test-helpers";
import type { INestApplication } from "@nestjs/common";
import type { LessonTypes, SupportedLanguages } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { CourseTest } from "test/factory/course.factory";

export const COURSE_VERSION_TABLES: Parameters<typeof truncateTables>[1] = [
  "course_version_revisions",
  "course_versions",
  ...LESSON_PROGRESS_TABLES,
];

type RunInTenant = <T>(fn: () => Promise<T>) => Promise<T>;

/**
 * Drives course versions over HTTP (drafts, publishing, learner and forced switches) and reads
 * back the version rows, learner runs and run progress they leave behind.
 */
export const createCourseVersionHelpers = ({
  app,
  db,
  dbAdmin,
  tenantId,
  runInTenant,
}: {
  app: INestApplication;
  db: DatabasePg;
  dbAdmin: DatabasePg;
  tenantId: UUIDType;
  runInTenant: RunInTenant;
}) => {
  const progressHelpers = createLessonProgressHelpers({ app, db, dbAdmin, tenantId, runInTenant });
  const server = () => app.getHttpServer();

  /** A published course owned by a signed-in content creator, who can manage its versions. */
  const arrangeAuthoredCourse = async (
    chapterLessonTypes: LessonTypes[][],
    courseOverrides: Partial<CourseTest> = {},
  ) => {
    const author = await progressHelpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
    const { course, chapters: courseChapters } = await progressHelpers.arrangeCourseWithContent({
      authorId: author.user.id,
      contentShape: chapterLessonTypes.map((lessonTypes) => ({ lessonTypes })),
      course: {
        status: COURSE_STATUSES.PUBLISHED,
        chapterCount: chapterLessonTypes.length,
        ...courseOverrides,
      },
    });

    return {
      author,
      course,
      chapters: courseChapters,
      lessons: courseChapters.flatMap(({ lessons: chapterLessons }) => chapterLessons),
    };
  };

  /** An enrolled learner who never opened the course, so they have no run on any version yet. */
  const arrangeLearnerWhoHasNotStarted = (courseId: UUIDType) =>
    progressHelpers.arrangeEnrolledStudent(courseId);

  /** An enrolled learner who opened the course, which starts their run, and completed the lessons. */
  const arrangeLearnerWithCompletedLessons = async (courseId: UUIDType, lessonIds: UUIDType[]) => {
    const learner = await progressHelpers.arrangeEnrolledStudent(courseId);
    await progressHelpers.fetchCourseProgress(learner, courseId);

    for (const lessonId of lessonIds) {
      await progressHelpers.completeLessonOverHttp(learner, lessonId);
    }

    return learner;
  };

  const fetchVersionOverview = (actor: SignedInUser, courseId: UUIDType, expectedStatus = 200) =>
    request(server())
      .get(`/api/course/${courseId}/versions`)
      .set("Cookie", actor.cookies)
      .expect(expectedStatus);

  const startDraft = (actor: SignedInUser, courseId: UUIDType, expectedStatus = 201) =>
    request(server())
      .post(`/api/course/${courseId}/versions/draft`)
      .set("Cookie", actor.cookies)
      .expect(expectedStatus);

  const publishDraft = (
    actor: SignedInUser,
    courseId: UUIDType,
    { expectedStatus = 201 }: { expectedStatus?: number } = {},
  ) =>
    request(server())
      .post(`/api/course/${courseId}/versions/draft/publish`)
      .set("Cookie", actor.cookies)
      .expect(expectedStatus);

  const publishDraftWording = (
    actor: SignedInUser,
    courseId: UUIDType,
    { expectedStatus = 201 }: { expectedStatus?: number } = {},
  ) =>
    request(server())
      .post(`/api/course/${courseId}/versions/draft/publish-wording`)
      .set("Cookie", actor.cookies)
      .expect(expectedStatus);

  const discardDraft = (actor: SignedInUser, courseId: UUIDType, expectedStatus = 200) =>
    request(server())
      .delete(`/api/course/${courseId}/versions/draft`)
      .set("Cookie", actor.cookies)
      .expect(expectedStatus);

  const fetchDraftChanges = (actor: SignedInUser, courseId: UUIDType, expectedStatus = 200) =>
    request(server())
      .get(`/api/course/${courseId}/versions/draft/changes`)
      .query({ language: SUPPORTED_LANGUAGES.EN })
      .set("Cookie", actor.cookies)
      .expect(expectedStatus);

  const fetchMyVersion = (learner: SignedInUser, courseId: UUIDType, expectedStatus = 200) =>
    request(server())
      .get(`/api/course/${courseId}/versions/mine`)
      .set("Cookie", learner.cookies)
      .expect(expectedStatus);

  const switchToNewestVersion = (learner: SignedInUser, courseId: UUIDType, expectedStatus = 201) =>
    request(server())
      .post(`/api/course/${courseId}/versions/mine/switch`)
      .set("Cookie", learner.cookies)
      .expect(expectedStatus);

  const repeatCourse = (learner: SignedInUser, courseId: UUIDType, currentStateId: UUIDType) =>
    request(server())
      .post(`/api/course/${courseId}/repeat`)
      .set("Cookie", learner.cookies)
      .send({ currentStateId })
      .expect(201);

  const forceSwitch = (
    actor: SignedInUser,
    courseId: UUIDType,
    { studentIds, expectedStatus = 201 }: { studentIds?: UUIDType[]; expectedStatus?: number } = {},
  ) =>
    request(server())
      .post(`/api/course/${courseId}/versions/force-switch`)
      .set("Cookie", actor.cookies)
      .send(studentIds ? { studentIds } : {})
      .expect(expectedStatus);

  const removeChapter = (actor: SignedInUser, chapterId: UUIDType, expectedStatus: number) =>
    request(server())
      .delete("/api/chapter")
      .query({ chapterId })
      .set("Cookie", actor.cookies)
      .expect(expectedStatus);

  const fetchCourseReport = (actor: SignedInUser, courseId: UUIDType) =>
    request(server())
      .post("/api/report/query")
      .set("Cookie", actor.cookies)
      .send({
        view: REPORT_VIEWS.COURSE,
        subjectId: courseId,
        groupIds: [],
        timezone: "UTC",
        language: SUPPORTED_LANGUAGES.EN,
        page: 1,
        pageSize: 25,
      })
      .expect(201);

  /** Starts a draft and publishes it as 2.0 after adding a lesson, so it differs structurally. */
  const fetchStudentsProgress = (actor: SignedInUser, courseId: UUIDType) =>
    request(server())
      .get(`/api/course/${courseId}/statistics/students-progress`)
      .query({ language: SUPPORTED_LANGUAGES.EN })
      .set("Cookie", actor.cookies)
      .expect(200);

  /** Publishes the next version with the given lesson changed, so learners who switch redo it. */
  const arrangeVersionWithChangedLessonPublished = async (
    author: SignedInUser,
    courseId: UUIDType,
    lessonLineageId: UUIDType,
  ) => {
    const draft = await startDraftAndFindIt(author, courseId);
    const changedLesson = await findLessonOfVersion(draft.versionId, lessonLineageId);
    await arrangeDraftLessonReworded(changedLesson.id, "Changed lesson title");
    await arrangeLessonAddedToDraft(draft.chapters[0].id);
    await publishDraft(author, courseId);

    return { draftVersionId: draft.versionId };
  };

  const arrangeStructuralVersionPublished = async (author: SignedInUser, courseId: UUIDType) => {
    const draft = await startDraftAndFindIt(author, courseId);
    const addedLesson = await arrangeLessonAddedToDraft(draft.chapters[0].id);
    await publishDraft(author, courseId);

    return { draftVersionId: draft.versionId, addedLesson };
  };

  const startDraftAndFindIt = async (author: SignedInUser, courseId: UUIDType) => {
    const response = await startDraft(author, courseId);
    const versionId: UUIDType = response.body.data.draft.id;

    return {
      versionId,
      chapters: await findVersionChapters(versionId),
      lessons: await findVersionLessons(versionId),
    };
  };

  const arrangeDraftLessonReworded = (lessonId: UUIDType, title: string) =>
    runInTenant(() =>
      db
        .update(lessons)
        .set({ title: buildJsonbFieldWithMultipleEntries({ [SUPPORTED_LANGUAGES.EN]: title }) })
        .where(eq(lessons.id, lessonId)),
    );

  const arrangeLessonAddedToDraft = (draftChapterId: UUIDType) =>
    runInTenant(async () => {
      const [chapter] = await db
        .update(chapters)
        .set({ lessonCount: sql`${chapters.lessonCount} + 1` })
        .where(eq(chapters.id, draftChapterId))
        .returning({ lessonCount: chapters.lessonCount });

      return createLessonFactory(db).create({
        chapterId: draftChapterId,
        displayOrder: chapter.lessonCount,
      });
    });

  /**
   * A quiz shaped like ones migrated from the legacy quiz model: the assessment shares the lesson's
   * ID, a fill-in-the-blanks prompt marks its blanks with unclosed tags, and the description keeps
   * the legacy text, whose markers name blanks that no longer exist.
   */
  const arrangeLegacyBlanksQuiz = (lessonId: UUIDType, blankCount: number) =>
    runInTenant(async () => {
      const { assessment } = await createQuizAssessmentFactory(db).create({
        id: lessonId,
        lessonId,
      });
      const [question] = await db
        .insert(assessmentQuestions)
        .values({
          assessmentId: assessment.id,
          questionType: ASSESSMENT_QUESTION_TYPES.FILL_IN_THE_BLANKS_TEXT,
          gradingMode: ASSESSMENT_GRADING_MODES.AUTOMATIC,
          displayOrder: 2,
          prompt: buildJsonbFieldWithMultipleEntries({ [SUPPORTED_LANGUAGES.EN]: "Fill in" }),
          title: buildJsonbFieldWithMultipleEntries({ [SUPPORTED_LANGUAGES.EN]: "Fill in" }),
        })
        .returning();
      const blanks = await db
        .insert(assessmentQuestionBlanks)
        .values(Array.from({ length: blankCount }, () => ({ questionId: question.id })))
        .returning();
      await db.insert(assessmentQuestionBlankAnswerSets).values(
        blanks.map((blank, index) => ({
          blankId: blank.id,
          language: SUPPORTED_LANGUAGES.EN,
          preferredAnswer: `answer ${index}`,
          acceptedAnswers: [`answer ${index}`],
        })),
      );
      const textMarking = (blankIds: string[]) =>
        blankIds
          .map((blankId, index) => `Statement ${index}<br />→ <blank-answer-${blankId}>`)
          .join("<br />");
      const prompt = textMarking(blanks.map(({ id }) => id));
      const legacyDescription = textMarking(blanks.map(() => randomUUID()));
      await db
        .update(assessmentQuestions)
        .set({
          prompt: buildJsonbFieldWithMultipleEntries({ [SUPPORTED_LANGUAGES.EN]: prompt }),
          description: buildJsonbFieldWithMultipleEntries({
            [SUPPORTED_LANGUAGES.EN]: legacyDescription,
          }),
        })
        .where(eq(assessmentQuestions.id, question.id));

      return { questionId: question.id };
    });

  /** A single-choice quiz whose options are stored once per language, in English and Polish. */
  const arrangeBilingualChoiceQuiz = (lessonId: UUIDType) =>
    runInTenant(async () => {
      const { question, options } = await createQuizAssessmentFactory(db).create({ lessonId });
      await db.insert(assessmentQuestionChoiceOptions).values(
        options.map(({ displayOrder, isCorrect, label }) => ({
          questionId: question.id,
          language: SUPPORTED_LANGUAGES.PL,
          displayOrder,
          isCorrect,
          label: `${label} (pl)`,
        })),
      );
    });

  const arrangeQuizWithStatementAndPairFeedback = (lessonId: UUIDType) =>
    runInTenant(async () => {
      const { assessment } = await createQuizAssessmentFactory(db).create({ lessonId });
      const title = buildJsonbFieldWithMultipleEntries({
        [SUPPORTED_LANGUAGES.EN]: "Animal sounds",
      });
      const common = {
        assessmentId: assessment.id,
        gradingMode: ASSESSMENT_GRADING_MODES.AUTOMATIC,
        prompt: title,
        title,
      };
      const [statement, matching] = await db
        .insert(assessmentQuestions)
        .values([
          { ...common, questionType: ASSESSMENT_QUESTION_TYPES.TRUE_OR_FALSE, displayOrder: 2 },
          { ...common, questionType: ASSESSMENT_QUESTION_TYPES.MATCHING, displayOrder: 3 },
        ])
        .returning();
      const answer = { language: SUPPORTED_LANGUAGES.EN, displayOrder: 1 };
      await db.insert(assessmentQuestionTrueFalseStatements).values({
        ...answer,
        questionId: statement.id,
        statement: "Dogs bark",
        correctValue: true,
        feedback: "Dogs bark.",
      });
      await db.insert(assessmentQuestionMatchingPairs).values([
        {
          ...answer,
          questionId: matching.id,
          prompt: "Cat",
          match: "Meow",
          feedback: "Cats meow.",
        },
        { ...answer, questionId: matching.id, displayOrder: 2, prompt: "Dog", match: "Woof" },
      ]);
    });

  const setQuizFeedback = (lessonId: UUIDType, feedback: { statement: string; pair: string }) =>
    runInTenant(async () => {
      const statements = assessmentQuestionTrueFalseStatements;
      const pairs = assessmentQuestionMatchingPairs;
      await db
        .update(statements)
        .set({ feedback: feedback.statement })
        .where(inArray(statements.questionId, questionIdsOfLesson(lessonId)));
      await db
        .update(pairs)
        .set({ feedback: feedback.pair })
        .where(
          and(inArray(pairs.questionId, questionIdsOfLesson(lessonId)), eq(pairs.displayOrder, 1)),
        );
    });

  const findQuizFeedback = (lessonId: UUIDType) =>
    runInTenant(async () => {
      const statements = assessmentQuestionTrueFalseStatements;
      const pairs = assessmentQuestionMatchingPairs;
      const [statement] = await db
        .select({ feedback: statements.feedback })
        .from(statements)
        .where(inArray(statements.questionId, questionIdsOfLesson(lessonId)));
      const [pair] = await db
        .select({ feedback: pairs.feedback })
        .from(pairs)
        .where(
          and(inArray(pairs.questionId, questionIdsOfLesson(lessonId)), eq(pairs.displayOrder, 1)),
        );
      return { statement: statement.feedback, pair: pair.feedback };
    });

  const arrangeDraftChoiceOptionRelabeled = (
    lessonId: UUIDType,
    option: { language: SupportedLanguages; displayOrder: number; label: string },
  ) =>
    runInTenant(() =>
      db
        .update(assessmentQuestionChoiceOptions)
        .set({ label: option.label })
        .where(
          and(
            inArray(assessmentQuestionChoiceOptions.questionId, questionIdsOfLesson(lessonId)),
            eq(assessmentQuestionChoiceOptions.language, option.language),
            eq(assessmentQuestionChoiceOptions.displayOrder, option.displayOrder),
          ),
        ),
    );

  const findChoiceOptionLabels = (lessonId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          language: assessmentQuestionChoiceOptions.language,
          displayOrder: assessmentQuestionChoiceOptions.displayOrder,
          label: assessmentQuestionChoiceOptions.label,
        })
        .from(assessmentQuestionChoiceOptions)
        .where(inArray(assessmentQuestionChoiceOptions.questionId, questionIdsOfLesson(lessonId)))
        .orderBy(
          asc(assessmentQuestionChoiceOptions.language),
          asc(assessmentQuestionChoiceOptions.displayOrder),
        ),
    );

  const questionIdsOfLesson = (lessonId: UUIDType) =>
    db
      .select({ id: assessmentQuestions.id })
      .from(assessmentQuestions)
      .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
      .where(eq(assessments.lessonId, lessonId));

  const arrangeResourceAttachedToLesson = (lessonId: UUIDType) =>
    runInTenant(() =>
      createResourceFactory(db)
        .linkedTo({ entityId: lessonId, entityType: ENTITY_TYPES.LESSON })
        .create(),
    );

  const arrangeLibraryAssetLinkedToLesson = (resourceId: UUIDType, lessonId: UUIDType) =>
    runInTenant(() =>
      createResourceEntityFactory(db).create({
        resourceId,
        entityId: lessonId,
        entityType: ENTITY_TYPES.LESSON,
      }),
    );

  const arrangeLibraryAsset = () => runInTenant(() => createResourceFactory(db).create());

  const findLessonResources = (lessonId: UUIDType) =>
    runInTenant(() =>
      db
        .select({ id: resources.id, reference: resources.reference, archived: resources.archived })
        .from(resources)
        .innerJoin(resourceEntity, eq(resourceEntity.resourceId, resources.id))
        .where(eq(resourceEntity.entityId, lessonId)),
    );

  const findResource = (resourceId: UUIDType) =>
    runInTenant(async () => {
      const [resource] = await db
        .select({ id: resources.id, archived: resources.archived })
        .from(resources)
        .where(eq(resources.id, resourceId));

      return resource;
    });

  const findBlanksQuizOfLesson = (lessonId: UUIDType) =>
    runInTenant(async () => {
      const [question] = await db
        .select({ id: assessmentQuestions.id, prompt: assessmentQuestions.prompt })
        .from(assessmentQuestions)
        .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
        .where(
          and(
            eq(assessments.lessonId, lessonId),
            eq(assessmentQuestions.questionType, ASSESSMENT_QUESTION_TYPES.FILL_IN_THE_BLANKS_TEXT),
          ),
        );
      const blanks = await db
        .select({ id: assessmentQuestionBlanks.id })
        .from(assessmentQuestionBlanks)
        .where(eq(assessmentQuestionBlanks.questionId, question.id));

      return {
        questionId: question.id,
        prompt: question.prompt,
        blankIds: blanks.map(({ id }) => id),
      };
    });

  const findVersionChapters = (versionId: UUIDType) =>
    runInTenant(() =>
      db
        .select({ id: chapters.id, lineageId: chapters.lineageId })
        .from(chapters)
        .where(eq(chapters.courseVersionId, versionId))
        .orderBy(asc(chapters.displayOrder)),
    );

  const findVersionLessons = (versionId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          id: lessons.id,
          lineageId: lessons.lineageId,
          title: lessons.title,
          chapterId: lessons.chapterId,
        })
        .from(lessons)
        .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
        .where(eq(chapters.courseVersionId, versionId))
        .orderBy(asc(chapters.displayOrder), asc(lessons.displayOrder)),
    );

  /** The copy of a lesson that the given version holds. */
  const findLessonOfVersion = async (versionId: UUIDType, lessonLineageId: UUIDType) => {
    const versionLessons = await findVersionLessons(versionId);
    const lesson = versionLessons.find(({ lineageId }) => lineageId === lessonLineageId);
    if (!lesson) throw new Error(`Version ${versionId} has no lesson of ${lessonLineageId}`);

    return lesson;
  };

  const findCourseVersions = (courseId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          id: courseVersions.id,
          status: courseVersions.status,
          major: courseVersions.major,
          minor: courseVersions.minor,
        })
        .from(courseVersions)
        .where(eq(courseVersions.courseId, courseId)),
    );

  const findVersionRevisions = (versionId: UUIDType) =>
    runInTenant(() =>
      db
        .select({ minor: courseVersionRevisions.minor })
        .from(courseVersionRevisions)
        .where(eq(courseVersionRevisions.courseVersionId, versionId)),
    );

  const findLearnerRuns = (studentId: UUIDType, courseId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          id: courseLearningStates.id,
          kind: courseLearningStates.kind,
          courseVersionId: courseLearningStates.courseVersionId,
          completedAt: courseLearningStates.completedAt,
          closedAt: courseLearningStates.closedAt,
          closeReason: courseLearningStates.closeReason,
        })
        .from(courseLearningStates)
        .where(
          and(
            eq(courseLearningStates.studentId, studentId),
            eq(courseLearningStates.courseId, courseId),
          ),
        )
        .orderBy(asc(courseLearningStates.createdAt)),
    );

  const findRunLessonProgress = (runId: UUIDType) =>
    runInTenant(() =>
      db
        .select({
          lessonId: studentLessonProgress.lessonId,
          completedAt: studentLessonProgress.completedAt,
        })
        .from(studentLessonProgress)
        .where(eq(studentLessonProgress.learningStateId, runId)),
    );

  return {
    ...progressHelpers,
    arrangeAuthoredCourse,
    arrangeLearnerWhoHasNotStarted,
    arrangeLearnerWithCompletedLessons,
    arrangeStructuralVersionPublished,
    arrangeVersionWithChangedLessonPublished,
    arrangeDraftLessonReworded,
    arrangeLessonAddedToDraft,
    arrangeLegacyBlanksQuiz,
    arrangeBilingualChoiceQuiz,
    arrangeQuizWithStatementAndPairFeedback,
    setQuizFeedback,
    findQuizFeedback,
    arrangeDraftChoiceOptionRelabeled,
    arrangeResourceAttachedToLesson,
    arrangeLibraryAsset,
    arrangeLibraryAssetLinkedToLesson,
    findChoiceOptionLabels,
    findLessonResources,
    findResource,
    findBlanksQuizOfLesson,
    startDraftAndFindIt,
    fetchVersionOverview,
    startDraft,
    publishDraft,
    publishDraftWording,
    discardDraft,
    fetchCourseReport,
    fetchStudentsProgress,
    fetchDraftChanges,
    fetchMyVersion,
    switchToNewestVersion,
    repeatCourse,
    forceSwitch,
    removeChapter,
    findVersionChapters,
    findVersionLessons,
    findLessonOfVersion,
    findCourseVersions,
    findVersionRevisions,
    findLearnerRuns,
    findRunLessonProgress,
  };
};
