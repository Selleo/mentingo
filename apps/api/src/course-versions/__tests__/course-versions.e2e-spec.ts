import {
  ACTIVITY_LOG_ACTION_TYPES,
  COURSE_LEARNING_STATE_CLOSE_REASONS,
  COURSE_LEARNING_STATE_KINDS,
  COURSE_PROGRESS_STATUSES,
  COURSE_TYPE,
  COURSE_VERSION_CHANGE_KINDS,
  COURSE_VERSION_STATUSES,
  LESSON_VERSION_CHANGE_STATUSES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { CourseVersionForcedSwitchService } from "src/course-versions/course-version-forced-switch.service";
import { FileService } from "src/file/file.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { chapters } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import {
  COURSE_VERSION_TABLES,
  createCourseVersionHelpers,
} from "../../../test/helpers/course-versions";
import {
  createCacheManagerMock,
  createFileServiceMock,
  requirePresent,
  resetCacheManagerMock,
  resetFileServiceMock,
} from "../../../test/helpers/lesson";
import { truncateTables } from "../../../test/helpers/test-helpers";
import { waitForOutbox } from "../../../test/helpers/wait-for-outbox";

import {
  CONTENT_WRITE_GUARD_CASES,
  CONTENT_WRITE_STATES,
  COURSE_VERSION_SWITCHED_EVENT_TYPE,
  DRAFT_CHANGE_CASES,
  DRAFT_EDITS,
  LEARNER_SWITCH_REFUSAL_CASES,
  LEARNER_SWITCH_STATES,
  LEGACY_QUIZ_BLANK_COUNT,
  ONE_OF_THREE_LESSONS_PROGRESS,
  QUIZ_AND_CONTENT_LESSONS,
  REWORDED_LESSON_TITLE,
  REWORDED_OPTION_LABEL,
  THREE_CONTENT_LESSONS,
  VERSION_MANAGEMENT_ACCESS_CASES,
  VERSION_MANAGEMENT_ACTIONS,
  WORDING_PUBLISH_REFUSAL_CASES,
} from "./course-versions.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";

const BLANK_MARKER_REGEX = /<blank-answer-([0-9a-f-]{36})>/g;
const blankMarkerIdsOf = (prompt: string) =>
  [...prompt.matchAll(BLANK_MARKER_REGEX)].map(([, blankId]) => blankId);
const withoutBlankMarkerIds = (prompt: string) => prompt.replace(BLANK_MARKER_REGEX, "<blank>");

const fileServiceMock = createFileServiceMock();
const cacheManagerMock = createCacheManagerMock();

type DraftEdit = (typeof DRAFT_EDITS)[keyof typeof DRAFT_EDITS];

describe("Course versions (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let helpers: ReturnType<typeof createCourseVersionHelpers>;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      enableActivityLogs: true,
      customProviders: [
        { provide: FileService, useValue: fileServiceMock },
        { provide: "CACHE_MANAGER", useValue: cacheManagerMock },
      ],
    });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runInTenant = (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn);
    helpers = createCourseVersionHelpers({
      app,
      db,
      dbAdmin,
      tenantId: e2e.defaultTenantId,
      runInTenant,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, COURSE_VERSION_TABLES);
    resetFileServiceMock(fileServiceMock);
    resetCacheManagerMock(cacheManagerMock);
    await helpers.arrangeGlobalSettings();
  });

  afterEach(async () => {
    await truncateTables(dbAdmin, COURSE_VERSION_TABLES);
  });

  const arrangeCourseWithStartedLearner = async () => {
    const authored = await helpers.arrangeAuthoredCourse(THREE_CONTENT_LESSONS);
    const learner = await helpers.arrangeLearnerWithCompletedLessons(authored.course.id, [
      authored.lessons[0].id,
    ]);

    return { ...authored, learner };
  };

  const arrangeDraftEdit = async (
    edit: DraftEdit,
    draft: Awaited<ReturnType<typeof helpers.startDraftAndFindIt>>,
  ) =>
    match(edit)
      .with(DRAFT_EDITS.NONE, async () => draft.lessons[0].lineageId)
      .with(DRAFT_EDITS.REWORD_LESSON, async () => {
        await helpers.arrangeDraftLessonReworded(draft.lessons[0].id, REWORDED_LESSON_TITLE);

        return draft.lessons[0].lineageId;
      })
      .with(DRAFT_EDITS.ADD_LESSON, async () => {
        const addedLesson = await helpers.arrangeLessonAddedToDraft(draft.chapters[0].id);

        return addedLesson.lineageId;
      })
      .exhaustive();

  describe("drafts", () => {
    it("reports that a draft is required once a learner has started the course", async () => {
      const { author, course } = await arrangeCourseWithStartedLearner();

      const response = await helpers.fetchVersionOverview(author, course.id);

      expect(response.body.data).toMatchObject({
        currentVersion: { major: 1, minor: 0 },
        draft: null,
        learnersStarted: true,
        draftRequired: true,
      });
    });

    it("starts a draft as a copy of the current version that keeps lesson lineage", async () => {
      const { author, course } = await arrangeCourseWithStartedLearner();
      const [publishedVersion] = await helpers.findCourseVersions(course.id);

      const draft = await helpers.startDraftAndFindIt(author, course.id);

      const publishedLessons = await helpers.findVersionLessons(publishedVersion.id);
      expect(draft.lessons.map(({ lineageId }) => lineageId)).toEqual(
        publishedLessons.map(({ lineageId }) => lineageId),
      );
      const publishedLessonIds = publishedLessons.map(({ id }) => id);
      expect(draft.lessons.filter(({ id }) => publishedLessonIds.includes(id))).toEqual([]);
    });

    it("returns the existing draft when a draft is started again", async () => {
      const { author, course } = await arrangeCourseWithStartedLearner();
      const firstResponse = await helpers.startDraft(author, course.id);

      const secondResponse = await helpers.startDraft(author, course.id);

      expect(secondResponse.body.data.draft.id).toBe(firstResponse.body.data.draft.id);
      expect(secondResponse.body.data.copiedIds).toEqual(
        expect.arrayContaining(firstResponse.body.data.copiedIds),
      );
      expect(await helpers.findCourseVersions(course.id)).toHaveLength(2);
    });

    it("returns the draft ID of every copied chapter, lesson, question and blank", async () => {
      const { author, course, lessons } =
        await helpers.arrangeAuthoredCourse(QUIZ_AND_CONTENT_LESSONS);
      const [quizLesson, contentLesson] = lessons;
      await helpers.arrangeLegacyBlanksQuiz(quizLesson.id, LEGACY_QUIZ_BLANK_COUNT);
      await helpers.arrangeLearnerWithCompletedLessons(course.id, [contentLesson.id]);
      const [publishedVersion] = await helpers.findCourseVersions(course.id);
      const publishedChapters = await helpers.findVersionChapters(publishedVersion.id);
      const publishedLessons = await helpers.findVersionLessons(publishedVersion.id);
      const publishedQuiz = await helpers.findBlanksQuizOfLesson(quizLesson.id);

      const response = await helpers.startDraft(author, course.id);

      const copiedIds: { publishedId: string; draftId: string }[] = response.body.data.copiedIds;
      const draftIdByPublishedId = new Map(
        copiedIds.map(({ publishedId, draftId }) => [publishedId, draftId]),
      );
      const draftVersionId: UUIDType = response.body.data.draft.id;
      const draftChapters = await helpers.findVersionChapters(draftVersionId);
      const draftLessons = await helpers.findVersionLessons(draftVersionId);
      const [draftQuizLesson] = draftLessons;
      const draftQuiz = await helpers.findBlanksQuizOfLesson(draftQuizLesson.id);
      const draftIdsOf = (publishedIds: string[]) =>
        publishedIds.map((publishedId) => draftIdByPublishedId.get(publishedId));

      expect(draftIdsOf(publishedChapters.map(({ id }) => id))).toEqual(
        draftChapters.map(({ id }) => id),
      );
      expect(draftIdsOf(publishedLessons.map(({ id }) => id))).toEqual(
        draftLessons.map(({ id }) => id),
      );
      expect(draftIdsOf([publishedQuiz.questionId])).toEqual([draftQuiz.questionId]);
      expect(draftIdsOf(publishedQuiz.blankIds).sort()).toEqual([...draftQuiz.blankIds].sort());
    });

    it.each(CONTENT_WRITE_GUARD_CASES)(
      "$title",
      async ({ state, expectedStatus, expectedMessage }) => {
        const { author, course, chapters } =
          await helpers.arrangeAuthoredCourse(THREE_CONTENT_LESSONS);
        await match(state)
          .with(CONTENT_WRITE_STATES.NO_LEARNER_STARTED, async () => undefined)
          .with(CONTENT_WRITE_STATES.LEARNER_STARTED, async () => {
            await helpers.arrangeLearnerWithCompletedLessons(course.id, [
              chapters[0].lessons[0].id,
            ]);
          })
          .with(CONTENT_WRITE_STATES.DRAFT_EXISTS, async () => {
            await helpers.arrangeLearnerWithCompletedLessons(course.id, [
              chapters[0].lessons[0].id,
            ]);
            await helpers.startDraft(author, course.id);
          })
          .exhaustive();

        const response = await helpers.removeChapter(
          author,
          chapters[0].chapter.id,
          expectedStatus,
        );

        expect(response.body.message).toBe(expectedMessage);
      },
    );

    it("discards the draft and its content while the published version stays intact", async () => {
      const { author, course, lessons } = await arrangeCourseWithStartedLearner();
      const draft = await helpers.startDraftAndFindIt(author, course.id);

      const response = await helpers.discardDraft(author, course.id);

      expect(response.body.data).toMatchObject({ draft: null, currentVersion: { major: 1 } });
      expect(await helpers.findVersionLessons(draft.versionId)).toEqual([]);
      expect(await helpers.findCourseVersions(course.id)).toEqual([
        expect.objectContaining({ status: COURSE_VERSION_STATUSES.PUBLISHED, major: 1 }),
      ]);
      const [publishedVersion] = await helpers.findCourseVersions(course.id);
      expect((await helpers.findVersionLessons(publishedVersion.id)).map(({ id }) => id)).toEqual(
        lessons.map(({ id }) => id),
      );
    });

    it("refuses to discard when there is no draft", async () => {
      const { author, course } = await arrangeCourseWithStartedLearner();

      const response = await helpers.discardDraft(author, course.id, 404);

      expect(response.body.message).toBe("courseVersion.errors.draftNotFound");
    });

    it("refuses drafts for SCORM courses", async () => {
      const { author, course } = await helpers.arrangeAuthoredCourse(THREE_CONTENT_LESSONS, {
        courseType: COURSE_TYPE.SCORM,
      });

      const response = await helpers.startDraft(author, course.id, 400);

      expect(response.body.message).toBe("courseVersion.errors.scormCourseNotVersioned");
    });

    it.each(VERSION_MANAGEMENT_ACCESS_CASES)(
      "refuses $action to content creators who do not own the course",
      async ({ action }) => {
        const { course } = await arrangeCourseWithStartedLearner();
        const otherCreator = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

        const response = await match(action)
          .with(VERSION_MANAGEMENT_ACTIONS.READ_OVERVIEW, () =>
            helpers.fetchVersionOverview(otherCreator, course.id, 403),
          )
          .with(VERSION_MANAGEMENT_ACTIONS.START_DRAFT, () =>
            helpers.startDraft(otherCreator, course.id, 403),
          )
          .with(VERSION_MANAGEMENT_ACTIONS.READ_DRAFT_CHANGES, () =>
            helpers.fetchDraftChanges(otherCreator, course.id, 403),
          )
          .with(VERSION_MANAGEMENT_ACTIONS.PUBLISH_DRAFT, () =>
            helpers.publishDraft(otherCreator, course.id, { expectedStatus: 403 }),
          )
          .with(VERSION_MANAGEMENT_ACTIONS.PUBLISH_DRAFT_WORDING, () =>
            helpers.publishDraftWording(otherCreator, course.id, { expectedStatus: 403 }),
          )
          .with(VERSION_MANAGEMENT_ACTIONS.DISCARD_DRAFT, () =>
            helpers.discardDraft(otherCreator, course.id, 403),
          )
          .exhaustive();

        expect(response.body.message).toBe("courseVersion.errors.manageAccessRequired");
      },
    );

    it("archives the resources the draft copied and keeps library assets it only linked", async () => {
      const { author, course, lessons } = await arrangeCourseWithStartedLearner();
      const attachedResource = await helpers.arrangeResourceAttachedToLesson(lessons[1].id);
      const libraryAsset = await helpers.arrangeLibraryAsset();
      const draft = await helpers.startDraftAndFindIt(author, course.id);
      const draftLessonId = draft.lessons[1].id;
      const [draftCopy] = await helpers.findLessonResources(draftLessonId);
      await helpers.arrangeLibraryAssetLinkedToLesson(libraryAsset.id, draftLessonId);

      await helpers.discardDraft(author, course.id);

      expect(draftCopy).toMatchObject({ reference: attachedResource.reference });
      expect(draftCopy.id).not.toBe(attachedResource.id);
      expect(await helpers.findResource(draftCopy.id)).toMatchObject({ archived: true });
      expect(await helpers.findResource(attachedResource.id)).toMatchObject({ archived: false });
      expect(await helpers.findResource(libraryAsset.id)).toMatchObject({ archived: false });
      expect(await helpers.findLessonResources(draftLessonId)).toEqual([]);
    });

    it("records starting and discarding a draft in activity logs", async () => {
      const { author, course } = await arrangeCourseWithStartedLearner();
      await helpers.startDraft(author, course.id);
      await helpers.discardDraft(author, course.id);

      const logs = await waitForOutbox(
        app,
        async () => [
          ...(await helpers.findActivityLogs(ACTIVITY_LOG_ACTION_TYPES.START_COURSE_DRAFT)),
          ...(await helpers.findActivityLogs(ACTIVITY_LOG_ACTION_TYPES.DISCARD_COURSE_DRAFT)),
        ],
        (foundLogs) => foundLogs.length >= 2,
      );

      expect(logs).toEqual([
        { resourceId: course.id, actorId: author.user.id },
        { resourceId: course.id, actorId: author.user.id },
      ]);
    });
  });

  describe("draft changes", () => {
    it.each(DRAFT_CHANGE_CASES)(
      "reports $edit as a $expectedKind change",
      async ({ edit, expectedKind, expectedEditedLessonStatus, expectedRedoRequired }) => {
        const { author, course } = await arrangeCourseWithStartedLearner();
        const draft = await helpers.startDraftAndFindIt(author, course.id);
        const editedLineageId = await arrangeDraftEdit(edit, draft);

        const response = await helpers.fetchDraftChanges(author, course.id);

        expect(response.body.data.kind).toBe(expectedKind);
        expect(response.body.data.lessons).toContainEqual(
          expect.objectContaining({
            lineageId: editedLineageId,
            status: expectedEditedLessonStatus,
            redoRequiredOnSwitch: expectedRedoRequired,
          }),
        );
      },
    );

    it("keeps a quiz migrated from the legacy quiz model identical in the draft", async () => {
      const { author, course, lessons } =
        await helpers.arrangeAuthoredCourse(QUIZ_AND_CONTENT_LESSONS);
      const [quizLesson, contentLesson] = lessons;
      await helpers.arrangeLegacyBlanksQuiz(quizLesson.id, LEGACY_QUIZ_BLANK_COUNT);
      await helpers.arrangeLearnerWithCompletedLessons(course.id, [contentLesson.id]);
      const draft = await helpers.startDraftAndFindIt(author, course.id);
      const [draftQuizLesson, draftContentLesson] = draft.lessons;
      await helpers.arrangeDraftLessonReworded(draftContentLesson.id, REWORDED_LESSON_TITLE);

      const response = await helpers.fetchDraftChanges(author, course.id);
      const publishedQuiz = await helpers.findBlanksQuizOfLesson(quizLesson.id);
      const draftQuiz = await helpers.findBlanksQuizOfLesson(draftQuizLesson.id);

      expect(response.body.data.kind).toBe(COURSE_VERSION_CHANGE_KINDS.WORDING);
      expect(response.body.data.lessons).toContainEqual(
        expect.objectContaining({
          lineageId: draftQuizLesson.lineageId,
          status: LESSON_VERSION_CHANGE_STATUSES.IDENTICAL,
        }),
      );
      const draftPrompt = requirePresent(
        draftQuiz.prompt[SUPPORTED_LANGUAGES.EN],
        "draft quiz prompt",
      );
      const publishedPrompt = requirePresent(
        publishedQuiz.prompt[SUPPORTED_LANGUAGES.EN],
        "published quiz prompt",
      );
      expect(draftQuiz.blankIds).toHaveLength(LEGACY_QUIZ_BLANK_COUNT);
      expect(blankMarkerIdsOf(draftPrompt).sort()).toEqual([...draftQuiz.blankIds].sort());
      expect(withoutBlankMarkerIds(draftPrompt)).toBe(withoutBlankMarkerIds(publishedPrompt));
    });
  });

  describe("structural publish", () => {
    it("publishes the draft as the next major version", async () => {
      const { author, course } = await arrangeCourseWithStartedLearner();
      const draft = await helpers.startDraftAndFindIt(author, course.id);
      await helpers.arrangeLessonAddedToDraft(draft.chapters[0].id);

      const response = await helpers.publishDraft(author, course.id);

      expect(response.body.data).toMatchObject({
        currentVersion: { id: draft.versionId, major: 2, minor: 0 },
        draft: null,
      });
      expect(await helpers.findCourseVersions(course.id)).toContainEqual(
        expect.objectContaining({
          id: draft.versionId,
          status: COURSE_VERSION_STATUSES.PUBLISHED,
        }),
      );
    });

    it("refuses to publish a draft without changes as a new version", async () => {
      const { author, course } = await arrangeCourseWithStartedLearner();
      await helpers.startDraftAndFindIt(author, course.id);

      const response = await helpers.publishDraft(author, course.id, { expectedStatus: 409 });

      expect(response.body.message).toBe("courseVersion.errors.noChanges");
      expect(await helpers.findCourseVersions(course.id)).toEqual([
        expect.objectContaining({ status: COURSE_VERSION_STATUSES.PUBLISHED }),
        expect.objectContaining({ status: COURSE_VERSION_STATUSES.DRAFT }),
      ]);
    });

    it("refuses to publish when there is no draft", async () => {
      const { author, course } = await arrangeCourseWithStartedLearner();

      const response = await helpers.publishDraft(author, course.id, { expectedStatus: 404 });

      expect(response.body.message).toBe("courseVersion.errors.draftNotFound");
    });

    it("keeps learners in progress on the version they started", async () => {
      const { author, course, learner } = await arrangeCourseWithStartedLearner();
      const [initialVersion] = await helpers.findCourseVersions(course.id);
      await helpers.arrangeStructuralVersionPublished(author, course.id);

      const response = await helpers.fetchMyVersion(learner, course.id);

      expect(response.body.data).toMatchObject({
        learnerVersion: { id: initialVersion.id, major: 1, minor: 0 },
        newestVersion: { major: 2, minor: 0 },
        newerVersionAvailable: true,
        completedLearnerVersion: false,
      });
    });

    it("starts learners who had not started on the newest version", async () => {
      const { author, course } = await helpers.arrangeAuthoredCourse(THREE_CONTENT_LESSONS);
      const { draftVersionId } = await helpers.arrangeStructuralVersionPublished(author, course.id);
      const [newestFirstLesson] = await helpers.findVersionLessons(draftVersionId);

      const newLearner = await helpers.arrangeLearnerWithCompletedLessons(course.id, [
        newestFirstLesson.id,
      ]);

      expect(await helpers.findLearnerRuns(newLearner.user.id, course.id)).toEqual([
        expect.objectContaining({
          kind: COURSE_LEARNING_STATE_KINDS.CURRENT,
          courseVersionId: draftVersionId,
        }),
      ]);
    });

    it("reports a learner's progress against the lessons of the version they are on", async () => {
      const { author, course, learner } = await arrangeCourseWithStartedLearner();
      await helpers.arrangeStructuralVersionPublished(author, course.id);

      const response = await helpers.fetchCourseReport(author, course.id);

      expect(response.body.data.rows).toEqual([
        expect.objectContaining({
          learner: expect.objectContaining({ id: learner.user.id }),
          progress: ONE_OF_THREE_LESSONS_PROGRESS,
        }),
      ]);
    });

    it("records the publication in activity logs", async () => {
      const { author, course } = await arrangeCourseWithStartedLearner();
      await helpers.arrangeStructuralVersionPublished(author, course.id);

      const logs = await helpers.waitForActivityLogs(
        ACTIVITY_LOG_ACTION_TYPES.PUBLISH_COURSE_VERSION,
      );

      expect(logs).toEqual([{ resourceId: course.id, actorId: author.user.id }]);
    });
  });

  describe("wording publish", () => {
    it("applies a reworded lesson to the current version as the next minor version", async () => {
      const { author, course, lessons } = await arrangeCourseWithStartedLearner();
      const [currentVersion] = await helpers.findCourseVersions(course.id);
      const draft = await helpers.startDraftAndFindIt(author, course.id);
      await helpers.arrangeDraftLessonReworded(draft.lessons[0].id, REWORDED_LESSON_TITLE);

      const response = await helpers.publishDraftWording(author, course.id);

      expect(response.body.data).toMatchObject({
        currentVersion: { id: currentVersion.id, major: 1, minor: 1 },
        draft: null,
      });
      const currentLessons = await helpers.findVersionLessons(currentVersion.id);
      expect(currentLessons.find(({ id }) => id === lessons[0].id)?.title).toMatchObject({
        [SUPPORTED_LANGUAGES.EN]: REWORDED_LESSON_TITLE,
      });
      expect(await helpers.findVersionRevisions(currentVersion.id)).toEqual([{ minor: 1 }]);
      expect(await helpers.findCourseVersions(course.id)).toHaveLength(1);
    });

    it("keeps learners on the current version without a newer version to switch to", async () => {
      const { author, course, learner } = await arrangeCourseWithStartedLearner();
      const draft = await helpers.startDraftAndFindIt(author, course.id);
      await helpers.arrangeDraftLessonReworded(draft.lessons[0].id, REWORDED_LESSON_TITLE);
      await helpers.publishDraftWording(author, course.id);

      const response = await helpers.fetchMyVersion(learner, course.id);

      expect(response.body.data).toMatchObject({
        learnerVersion: { major: 1, minor: 1 },
        newerVersionAvailable: false,
        lessonsToRedoCount: 0,
      });
    });

    it("rewords only the language of a choice option stored once per language", async () => {
      const { author, course, lessons } =
        await helpers.arrangeAuthoredCourse(QUIZ_AND_CONTENT_LESSONS);
      const [quizLesson, contentLesson] = lessons;
      await helpers.arrangeBilingualChoiceQuiz(quizLesson.id);
      await helpers.arrangeLearnerWithCompletedLessons(course.id, [contentLesson.id]);
      const publishedLabels = await helpers.findChoiceOptionLabels(quizLesson.id);
      const draft = await helpers.startDraftAndFindIt(author, course.id);
      await helpers.arrangeDraftChoiceOptionRelabeled(draft.lessons[0].id, {
        language: SUPPORTED_LANGUAGES.EN,
        displayOrder: 1,
        label: REWORDED_OPTION_LABEL,
      });

      const changes = await helpers.fetchDraftChanges(author, course.id);
      await helpers.publishDraftWording(author, course.id);

      expect(changes.body.data).toMatchObject({
        kind: COURSE_VERSION_CHANGE_KINDS.WORDING,
        wordingChangeCount: 1,
      });
      expect(await helpers.findChoiceOptionLabels(quizLesson.id)).toEqual(
        publishedLabels.map((option) =>
          option.language === SUPPORTED_LANGUAGES.EN && option.displayOrder === 1
            ? { ...option, label: REWORDED_OPTION_LABEL }
            : option,
        ),
      );
    });

    it("publishes feedback on true/false statements and matching pairs as wording", async () => {
      const { author, course, lessons } =
        await helpers.arrangeAuthoredCourse(QUIZ_AND_CONTENT_LESSONS);
      const [quizLesson, contentLesson] = lessons;
      await helpers.arrangeQuizWithStatementAndPairFeedback(quizLesson.id);
      await helpers.arrangeLearnerWithCompletedLessons(course.id, [contentLesson.id]);
      const draft = await helpers.startDraftAndFindIt(author, course.id);
      const draftId = draft.lessons[0].id;
      const original = { statement: "Dogs bark.", pair: "Cats meow." };
      expect(await helpers.findQuizFeedback(draftId)).toEqual(original);

      const edited = { statement: "Barking is normal.", pair: "A cat can also purr." };
      await helpers.setQuizFeedback(draftId, edited);
      expect(await helpers.findQuizFeedback(quizLesson.id)).toEqual(original);
      const changes = await helpers.fetchDraftChanges(author, course.id);
      expect(changes.body.data).toMatchObject({
        kind: COURSE_VERSION_CHANGE_KINDS.WORDING,
        wordingChangeCount: 2,
      });

      const result = await helpers.publishDraftWording(author, course.id);
      expect(result.body.data.currentVersion).toMatchObject({ major: 1, minor: 1 });
      expect(await helpers.findQuizFeedback(quizLesson.id)).toEqual(edited);
    });

    it.each(WORDING_PUBLISH_REFUSAL_CASES)(
      "refuses a wording publish of a draft with $edit",
      async ({ edit, expectedMessage }) => {
        const { author, course } = await arrangeCourseWithStartedLearner();
        const draft = await helpers.startDraftAndFindIt(author, course.id);
        await arrangeDraftEdit(edit, draft);

        const response = await helpers.publishDraftWording(author, course.id, {
          expectedStatus: 409,
        });

        expect(response.body.message).toBe(expectedMessage);
      },
    );
  });

  describe("learner switch", () => {
    /** 1.0 has three lessons; 2.0 rewords the second and adds a fourth. */
    const arrangeSecondVersionWithRewordedAndAddedLesson = async (
      author: SignedInUser,
      courseId: UUIDType,
    ) => {
      const draft = await helpers.startDraftAndFindIt(author, courseId);
      await helpers.arrangeDraftLessonReworded(draft.lessons[1].id, REWORDED_LESSON_TITLE);
      await helpers.arrangeLessonAddedToDraft(draft.chapters[0].id);
      await helpers.publishDraft(author, courseId);

      return draft;
    };

    const arrangeLearnerHalfwayThroughFirstVersion = async () => {
      const authored = await helpers.arrangeAuthoredCourse(THREE_CONTENT_LESSONS);
      const learner = await helpers.arrangeLearnerWithCompletedLessons(authored.course.id, [
        authored.lessons[0].id,
        authored.lessons[1].id,
      ]);
      const newestVersion = await arrangeSecondVersionWithRewordedAndAddedLesson(
        authored.author,
        authored.course.id,
      );

      return { ...authored, learner, newestVersion };
    };

    it("tells a learner on an older version how many lessons they must redo", async () => {
      const { course, learner } = await arrangeLearnerHalfwayThroughFirstVersion();

      const response = await helpers.fetchMyVersion(learner, course.id);

      expect(response.body.data).toMatchObject({
        newerVersionAvailable: true,
        lessonsToRedoCount: 2,
      });
    });

    it("carries over completion of identical lessons with their original dates", async () => {
      const { course, learner, lessons, newestVersion } =
        await arrangeLearnerHalfwayThroughFirstVersion();
      const [firstRun] = await helpers.findLearnerRuns(learner.user.id, course.id);
      const firstRunProgress = await helpers.findRunLessonProgress(firstRun.id);
      const originalCompletion = firstRunProgress.find(
        ({ lessonId }) => lessonId === lessons[0].id,
      );

      const response = await helpers.switchToNewestVersion(learner, course.id);

      expect(response.body.data).toMatchObject({
        learnerVersion: { id: newestVersion.versionId, major: 2 },
        newerVersionAvailable: false,
      });
      const [, newRun] = await helpers.findLearnerRuns(learner.user.id, course.id);
      expect(await helpers.findRunLessonProgress(newRun.id)).toEqual([
        {
          lessonId: newestVersion.lessons[0].id,
          completedAt: requirePresent(originalCompletion, "first lesson completion").completedAt,
        },
      ]);
    });

    it("keeps the run on the older version as closed history", async () => {
      const { course, learner, newestVersion } = await arrangeLearnerHalfwayThroughFirstVersion();
      const [initialVersion] = (await helpers.findCourseVersions(course.id)).filter(
        ({ id }) => id !== newestVersion.versionId,
      );

      await helpers.switchToNewestVersion(learner, course.id);

      expect(await helpers.findLearnerRuns(learner.user.id, course.id)).toEqual([
        expect.objectContaining({
          kind: COURSE_LEARNING_STATE_KINDS.CLOSED,
          courseVersionId: initialVersion.id,
          closeReason: COURSE_LEARNING_STATE_CLOSE_REASONS.SWITCHED_VERSION,
          closedAt: expect.any(String),
        }),
        expect.objectContaining({
          kind: COURSE_LEARNING_STATE_KINDS.CURRENT,
          courseVersionId: newestVersion.versionId,
          closedAt: null,
        }),
      ]);
    });

    it("starts a completed learner on the newest version as a repetition and keeps their completion", async () => {
      const { author, course, lessons } =
        await helpers.arrangeAuthoredCourse(THREE_CONTENT_LESSONS);
      const learner = await helpers.arrangeLearnerWithCompletedLessons(
        course.id,
        lessons.map(({ id }) => id),
      );
      await helpers.waitForCourseEnrollmentProgress(
        learner.user.id,
        course.id,
        (enrollment) => enrollment?.progress === COURSE_PROGRESS_STATUSES.COMPLETED,
      );
      const { draftVersionId } = await helpers.arrangeStructuralVersionPublished(author, course.id);

      await helpers.switchToNewestVersion(learner, course.id);

      expect(await helpers.findLearnerRuns(learner.user.id, course.id)).toEqual([
        expect.objectContaining({
          kind: COURSE_LEARNING_STATE_KINDS.CURRENT,
          completedAt: expect.any(String),
          closedAt: null,
        }),
        expect.objectContaining({
          kind: COURSE_LEARNING_STATE_KINDS.REPETITION,
          courseVersionId: draftVersionId,
        }),
      ]);
    });

    it.each(LEARNER_SWITCH_REFUSAL_CASES)(
      "refuses a switch for a learner who is $state",
      async ({ state, expectedStatus, expectedMessage }) => {
        const { author, course } = await helpers.arrangeAuthoredCourse(THREE_CONTENT_LESSONS);
        const { draftVersionId } = await helpers.arrangeStructuralVersionPublished(
          author,
          course.id,
        );
        const learner = await match(state)
          .with(LEARNER_SWITCH_STATES.NOT_ENROLLED, () => helpers.arrangeSignedInStudent())
          .with(LEARNER_SWITCH_STATES.NOT_STARTED, () =>
            helpers.arrangeLearnerWhoHasNotStarted(course.id),
          )
          .with(LEARNER_SWITCH_STATES.ON_NEWEST_VERSION, async () => {
            const [newestFirstLesson] = await helpers.findVersionLessons(draftVersionId);

            return helpers.arrangeLearnerWithCompletedLessons(course.id, [newestFirstLesson.id]);
          })
          .exhaustive();

        const response = await helpers.switchToNewestVersion(learner, course.id, expectedStatus);

        expect(response.body.message).toBe(expectedMessage);
      },
    );
  });

  describe("forced switch", () => {
    const arrangeLearnersOnFirstVersionAndPublishSecond = async () => {
      const authored = await helpers.arrangeAuthoredCourse(THREE_CONTENT_LESSONS);
      const firstLessonId = authored.lessons[0].id;
      const inProgressLearners = [
        await helpers.arrangeLearnerWithCompletedLessons(authored.course.id, [firstLessonId]),
        await helpers.arrangeLearnerWithCompletedLessons(authored.course.id, [firstLessonId]),
      ];
      const completedLearner = await helpers.arrangeLearnerWithCompletedLessons(
        authored.course.id,
        authored.lessons.map(({ id }) => id),
      );
      await helpers.waitForCourseEnrollmentProgress(
        completedLearner.user.id,
        authored.course.id,
        (enrollment) => enrollment?.progress === COURSE_PROGRESS_STATUSES.COMPLETED,
      );
      const { draftVersionId } = await helpers.arrangeStructuralVersionPublished(
        authored.author,
        authored.course.id,
      );

      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

      return {
        ...authored,
        admin,
        inProgressLearners,
        completedLearner,
        newestVersionId: draftVersionId,
      };
    };

    const findLearnerVersionId = async (learner: SignedInUser, courseId: UUIDType) => {
      const response = await helpers.fetchMyVersion(learner, courseId);

      return response.body.data.learnerVersion?.id;
    };

    const switchLearnersAsWorker = (
      courseId: UUIDType,
      courseVersionId: UUIDType,
      admin: SignedInUser,
      studentIds: UUIDType[],
    ) =>
      runInTenant(() =>
        app.get(CourseVersionForcedSwitchService).switchLearners({
          courseId,
          courseVersionId,
          actorId: admin.user.id,
          studentIds,
        }),
      );

    it("refuses a forced switch from the course's author, since it is for administrators", async () => {
      const { author, course } = await arrangeLearnersOnFirstVersionAndPublishSecond();

      await helpers.forceSwitch(author, course.id, { expectedStatus: 403 });
    });

    it("moves learners to the approved version even when a newer one was published since", async () => {
      const { admin, author, course, inProgressLearners, newestVersionId } =
        await arrangeLearnersOnFirstVersionAndPublishSecond();
      const [learner] = inProgressLearners;
      const { draftVersionId: laterVersionId } = await helpers.arrangeStructuralVersionPublished(
        author,
        course.id,
      );

      const failedStudentIds = await switchLearnersAsWorker(course.id, newestVersionId, admin, [
        learner.user.id,
      ]);

      expect(failedStudentIds).toEqual([]);
      expect(await findLearnerVersionId(learner, course.id)).toBe(newestVersionId);
      expect(await findLearnerVersionId(learner, course.id)).not.toBe(laterVersionId);
    });

    it("leaves a learner who completed after the switch was requested on their completion", async () => {
      const { admin, course, completedLearner, newestVersionId } =
        await arrangeLearnersOnFirstVersionAndPublishSecond();
      const runsBefore = await helpers.findLearnerRuns(completedLearner.user.id, course.id);

      const failedStudentIds = await switchLearnersAsWorker(course.id, newestVersionId, admin, [
        completedLearner.user.id,
      ]);

      expect(failedStudentIds).toEqual([]);
      expect(await helpers.findLearnerRuns(completedLearner.user.id, course.id)).toEqual(
        runsBefore,
      );
    });

    it("moves every learner in progress on an older version and leaves completed learners", async () => {
      const { admin, course, inProgressLearners, completedLearner, newestVersionId } =
        await arrangeLearnersOnFirstVersionAndPublishSecond();
      const completedLearnerVersionId = await findLearnerVersionId(completedLearner, course.id);

      const response = await helpers.forceSwitch(admin, course.id);

      expect(response.body.data).toEqual({
        courseVersionId: newestVersionId,
        queuedLearnerCount: 2,
      });
      const learnerVersionIds = await waitForOutbox(
        app,
        () =>
          Promise.all(
            inProgressLearners.map((learner) => findLearnerVersionId(learner, course.id)),
          ),
        (versionIds) => versionIds.every((versionId) => versionId === newestVersionId),
      );
      expect(learnerVersionIds).toEqual([newestVersionId, newestVersionId]);
      expect(await findLearnerVersionId(completedLearner, course.id)).toBe(
        completedLearnerVersionId,
      );
    });

    it("moves only the selected learners", async () => {
      const { admin, course, inProgressLearners, newestVersionId } =
        await arrangeLearnersOnFirstVersionAndPublishSecond();
      const [selectedLearner, otherLearner] = inProgressLearners;
      const otherLearnerVersionId = await findLearnerVersionId(otherLearner, course.id);

      const response = await helpers.forceSwitch(admin, course.id, {
        studentIds: [selectedLearner.user.id],
      });

      expect(response.body.data.queuedLearnerCount).toBe(1);
      await waitForOutbox(
        app,
        () => findLearnerVersionId(selectedLearner, course.id),
        (versionId) => versionId === newestVersionId,
      );
      expect(await findLearnerVersionId(otherLearner, course.id)).toBe(otherLearnerVersionId);
    });

    it("publishes a switched event for every learner it moves", async () => {
      const { admin, course } = await arrangeLearnersOnFirstVersionAndPublishSecond();

      await helpers.forceSwitch(admin, course.id);

      const eventCounts = await waitForOutbox(
        app,
        () => helpers.countOutboxEvents([COURSE_VERSION_SWITCHED_EVENT_TYPE]),
        (counts) => counts[COURSE_VERSION_SWITCHED_EVENT_TYPE] >= 2,
      );
      expect(eventCounts).toEqual({ [COURSE_VERSION_SWITCHED_EVENT_TYPE]: 2 });
    });

    it("records the forced switch in activity logs", async () => {
      const { admin, course } = await arrangeLearnersOnFirstVersionAndPublishSecond();

      await helpers.forceSwitch(admin, course.id);

      const logs = await helpers.waitForActivityLogs(
        ACTIVITY_LOG_ACTION_TYPES.FORCE_COURSE_VERSION_SWITCH,
      );
      expect(logs).toEqual([{ resourceId: course.id, actorId: admin.user.id }]);
    });

    it("queues nobody when every learner is on the newest version or completed", async () => {
      const { admin, course, inProgressLearners } =
        await arrangeLearnersOnFirstVersionAndPublishSecond();
      for (const learner of inProgressLearners) {
        await helpers.switchToNewestVersion(learner, course.id);
      }

      const response = await helpers.forceSwitch(admin, course.id);

      expect(response.body.data.queuedLearnerCount).toBe(0);
    });
  });

  describe("guest access", () => {
    const arrangeFreeCourseWithDraftLesson = async () => {
      await helpers.updateGlobalSetting("unregisteredUserCoursesAccessibility", true);
      const { author, course, lessons } = await arrangeCourseWithStartedLearner();
      const draft = await helpers.startDraftAndFindIt(author, course.id);
      const draftOnlyLesson = await helpers.arrangeLessonAddedToDraft(draft.chapters[0].id);
      await runInTenant(() =>
        db.update(chapters).set({ isFreemium: true }).where(eq(chapters.courseId, course.id)),
      );

      return { publishedLesson: lessons[0], draftOnlyLesson };
    };

    const getLessonAsGuest = (lessonId: UUIDType) =>
      request(app.getHttpServer())
        .get(`/api/lesson/${lessonId}`)
        .query({ language: SUPPORTED_LANGUAGES.EN });

    it("shows guests a free lesson of the published version but not one only in the draft", async () => {
      const { publishedLesson, draftOnlyLesson } = await arrangeFreeCourseWithDraftLesson();

      await getLessonAsGuest(publishedLesson.id).expect(200);
      await getLessonAsGuest(draftOnlyLesson.id).expect(401);
    });

    it("refuses guests the resources of a lesson only in the draft", async () => {
      const { draftOnlyLesson } = await arrangeFreeCourseWithDraftLesson();
      const draftResource = await helpers.arrangeResourceAttachedToLesson(draftOnlyLesson.id);

      await request(app.getHttpServer())
        .get(`/api/lesson/lesson-resource/${draftResource.id}`)
        .expect(403);
    });
  });

  describe("completed version", () => {
    it("keeps the version number a learner completed when its wording is fixed later", async () => {
      const { author, course, lessons } =
        await helpers.arrangeAuthoredCourse(THREE_CONTENT_LESSONS);
      const learner = await helpers.arrangeLearnerWithCompletedLessons(
        course.id,
        lessons.map(({ id }) => id),
      );
      await helpers.waitForCourseEnrollmentProgress(
        learner.user.id,
        course.id,
        (enrollment) => enrollment?.progress === COURSE_PROGRESS_STATUSES.COMPLETED,
      );
      const draft = await helpers.startDraftAndFindIt(author, course.id);
      await helpers.arrangeDraftLessonReworded(draft.lessons[0].id, REWORDED_LESSON_TITLE);
      await helpers.publishDraftWording(author, course.id);
      const admin = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

      const response = await helpers.fetchStudentsProgress(admin, course.id);

      expect(response.body.data).toEqual([
        expect.objectContaining({
          completedVersionNumber: "1.0",
          learnerVersionNumber: "1.1",
        }),
      ]);
    });
  });
});
