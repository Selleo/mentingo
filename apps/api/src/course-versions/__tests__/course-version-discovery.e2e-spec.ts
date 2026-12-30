import {
  COURSE_LEARNING_STATE_HEADER,
  COURSE_LEARNING_STATE_KINDS,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_PERMISSIONS,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { inArray } from "drizzle-orm";
import readXlsxFile from "read-excel-file/node";
import request from "supertest";
import { match } from "ts-pattern";

import { SEARCH_ENTITY_TYPES } from "src/global-search/global-search.constants";
import { HybridSearchRepository } from "src/global-search/hybrid-search.repository";
import { SearchIndexService } from "src/global-search/search-index.service";
import { REPORT_HEADERS } from "src/report/constants/report-headers";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { searchDocuments } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createCourseFactory } from "../../../test/factory/course.factory";
import {
  MATCHING_EMBEDDING,
  createSearchChunkFactory,
} from "../../../test/factory/search-chunk.factory";
import { createCourseVersionHelpers } from "../../../test/helpers/course-versions";
import { requirePresent } from "../../../test/helpers/lesson";
import { truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  SEARCHED_LESSON_TITLE,
  SEARCH_CASES,
  SEARCH_METHODS,
  SEARCH_QUERY,
  TWO_CONTENT_LESSONS,
} from "./course-version-discovery.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { SignedInUser } from "test/helpers/course-enrollment";

describe("Search, reports and dashboard across course versions (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let helpers: ReturnType<typeof createCourseVersionHelpers>;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true });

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
    await runInTenant(() => truncateAllTables(dbAdmin, db));
  });

  afterEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
  });

  describe("search", () => {
    const indexLessons = (lessonIds: UUIDType[]) =>
      runInTenant(() => app.get(SearchIndexService).refreshLessons(lessonIds));

    const findIndexedLessonIds = async (lessonIds: UUIDType[]) => {
      const documents = await runInTenant(() =>
        db
          .selectDistinct({ lessonId: searchDocuments.entityId })
          .from(searchDocuments)
          .where(inArray(searchDocuments.entityId, lessonIds)),
      );

      return documents.map(({ lessonId }) => lessonId);
    };

    /** The same lesson is indexed, with its embedding, in both versions of the course. */
    const arrangeLessonIndexedInTwoVersions = async () => {
      const { author, course, lessons } = await helpers.arrangeAuthoredCourse(TWO_CONTENT_LESSONS);
      const [searchedLesson, completedLesson] = lessons;
      await helpers.arrangeDraftLessonReworded(searchedLesson.id, SEARCHED_LESSON_TITLE);
      const learner = await helpers.arrangeLearnerWithCompletedLessons(course.id, [
        completedLesson.id,
      ]);
      const { draftVersionId } = await helpers.arrangeStructuralVersionPublished(author, course.id);
      const newerLesson = await helpers.findLessonOfVersion(
        draftVersionId,
        searchedLesson.lineageId,
      );
      await indexLessons([searchedLesson.id, newerLesson.id]);
      await runInTenant(async () => {
        for (const entityId of [searchedLesson.id, newerLesson.id]) {
          await createSearchChunkFactory(db).create({ entityId, content: SEARCHED_LESSON_TITLE });
        }
      });

      return {
        course,
        learner,
        olderLessonId: searchedLesson.id,
        newerLessonId: newerLesson.id,
      };
    };

    const searchLessonIds = async (
      { user }: SignedInUser,
      { method, learnerLessons }: (typeof SEARCH_CASES)[number],
    ) => {
      const actor: CurrentUserType = {
        userId: user.id,
        email: user.email,
        tenantId: user.tenantId,
        roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT],
        permissions: SYSTEM_ROLE_PERMISSIONS[SYSTEM_ROLE_SLUGS.STUDENT],
      };
      const hybridSearchRepository = app.get(HybridSearchRepository);
      const matches = await runInTenant(() =>
        match(method)
          .with(SEARCH_METHODS.KEYWORD, () =>
            hybridSearchRepository.findKeywordMatches(
              SEARCH_ENTITY_TYPES.LESSON,
              SEARCH_QUERY,
              actor,
              false,
              learnerLessons,
            ),
          )
          .with(SEARCH_METHODS.SEMANTIC, () =>
            hybridSearchRepository.findSemanticMatches(
              SEARCH_ENTITY_TYPES.LESSON,
              MATCHING_EMBEDDING,
              actor,
              false,
              learnerLessons,
            ),
          )
          .exhaustive(),
      );

      return matches.map(({ entityId }) => entityId);
    };

    it.each(SEARCH_CASES)(
      "finds only the lesson of the learner's version by $method (learner lessons only: $learnerLessons)",
      async (searchCase) => {
        const { course, learner, olderLessonId, newerLessonId } =
          await arrangeLessonIndexedInTwoVersions();

        expect(await searchLessonIds(learner, searchCase)).toEqual([olderLessonId]);
        await helpers.switchToNewestVersion(learner, course.id);
        expect(await searchLessonIds(learner, searchCase)).toEqual([newerLessonId]);
      },
    );

    it("removes only the draft's lessons from the search index when it is discarded", async () => {
      const { author, course, lessons } = await helpers.arrangeAuthoredCourse(TWO_CONTENT_LESSONS);
      await helpers.arrangeLearnerWithCompletedLessons(course.id, [lessons[0].id]);
      const draft = await helpers.startDraftAndFindIt(author, course.id);
      const publishedLessonIds = lessons.map(({ id }) => id);
      const draftLessonIds = draft.lessons.map(({ id }) => id);
      await indexLessons([...publishedLessonIds, ...draftLessonIds]);
      expect(await findIndexedLessonIds(draftLessonIds)).toHaveLength(draftLessonIds.length);

      await helpers.discardDraft(author, course.id);

      expect(await findIndexedLessonIds(draftLessonIds)).toEqual([]);
      expect(await findIndexedLessonIds(publishedLessonIds)).toHaveLength(
        publishedLessonIds.length,
      );
    });
  });

  describe("results of a learner who completed a version and switched", () => {
    const arrangeCompletedLearnerSwitched = async () => {
      const { author, course, lessons } = await helpers.arrangeAuthoredCourse(TWO_CONTENT_LESSONS);
      const learner = await helpers.arrangeLearnerWithCompletedLessons(
        course.id,
        lessons.map(({ id }) => id),
      );
      await helpers.arrangeStructuralVersionPublished(author, course.id);
      await helpers.switchToNewestVersion(learner, course.id);

      return { course, lessons };
    };

    it("stay complete in the downloaded summary report", async () => {
      const { course } = await arrangeCompletedLearnerSwitched();
      const administrator = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);

      const response = await request(app.getHttpServer())
        .get("/api/report/summary")
        .query({ language: SUPPORTED_LANGUAGES.EN, courseId: course.id })
        .set("Cookie", administrator.cookies)
        .responseType("blob")
        .expect(200);

      const [headers, ...rows] = await readXlsxFile(response.body);
      const cellOf = (column: string) => rows[0][headers.indexOf(column)];
      expect(rows).toHaveLength(1);
      expect({
        lessonCount: cellOf(REPORT_HEADERS.en.lessonCount),
        completedLessons: cellOf(REPORT_HEADERS.en.completedLessons),
        progress: cellOf(REPORT_HEADERS.en.progressPercentage),
      }).toEqual({ lessonCount: 2, completedLessons: 2, progress: "100%" });
    });

    it("list the completed version's lessons in the integration API", async () => {
      const { course, lessons } = await arrangeCompletedLearnerSwitched();
      const administrator = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const keyResponse = await request(app.getHttpServer())
        .post("/api/integration/keys")
        .set("Cookie", administrator.cookies)
        .send({ name: "Test integration key" })
        .expect(201);

      const response = await request(app.getHttpServer())
        .get("/api/integration/training-results")
        .set("X-API-Key", keyResponse.body.data.key)
        .set("X-Tenant-Id", administrator.user.tenantId)
        .query({ scope: "course", courseId: course.id })
        .expect(200);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].courses[0].lessons).toEqual(
        lessons.map(({ id }) => expect.objectContaining({ lessonId: id, completed: true })),
      );
    });
  });

  it("continues a repeated course from its first lesson not completed in the repetition", async () => {
    const { course, lessons } = await helpers.arrangeAuthoredCourse(TWO_CONTENT_LESSONS, {
      settings: { ...createCourseFactory(db).build().settings, repetitionEnabled: true },
    });
    const learner = await helpers.arrangeLearnerWithCompletedLessons(
      course.id,
      lessons.map(({ id }) => id),
    );
    const [completedRun] = await helpers.findLearnerRuns(learner.user.id, course.id);
    await helpers.repeatCourse(learner, course.id, completedRun.id);
    const runs = await helpers.findLearnerRuns(learner.user.id, course.id);
    const repetitionRun = requirePresent(
      runs.find(({ kind }) => kind === COURSE_LEARNING_STATE_KINDS.REPETITION),
      "repetition run",
    );
    const fetchNextLessonId = async () => {
      const response = await request(app.getHttpServer())
        .get("/api/course/dashboard-summary")
        .query({ language: SUPPORTED_LANGUAGES.EN })
        .set("Cookie", learner.cookies)
        .expect(200);

      return response.body.data.continueLearningCourses[0].lesson?.id;
    };

    expect(await fetchNextLessonId()).toBe(lessons[0].id);
    await helpers
      .completeLessonOverHttp(learner, lessons[0].id)
      .set(COURSE_LEARNING_STATE_HEADER, repetitionRun.id);
    expect(await fetchNextLessonId()).toBe(lessons[1].id);
  });
});
