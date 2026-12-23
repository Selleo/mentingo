import { Inject, Injectable } from "@nestjs/common";
import {
  COURSE_LEARNING_STATE_KINDS,
  COURSE_VERSION_STATUSES,
  SCORM_PACKAGE_ENTITY_TYPE,
  type SupportedLanguages,
} from "@repo/shared";
import {
  and,
  count,
  desc,
  eq,
  getTableColumns,
  inArray,
  ne,
  not,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { match } from "ts-pattern";

import { DatabasePg, type UUIDType } from "src/common";
import { deleteJsonbField, setJsonbField } from "src/common/helpers/sqlHelpers";
import {
  courseLearningWritesLock,
  learningStateStarted,
  openLearningState,
} from "src/course-repetition/course-learning-state.sql";
import { DB } from "src/storage/db/db.providers";
import {
  assessmentFeedbackRanges,
  assessmentQuestionBlankAnswerSets,
  assessmentQuestionBlanks,
  assessmentQuestionChoiceOptions,
  assessmentQuestionDragAndDropOptions,
  assessmentQuestionMatchingPairs,
  assessmentQuestions,
  assessmentQuestionScaleOptions,
  assessmentQuestionTrueFalseStatements,
  assessments,
  chapters,
  courseLearningStates,
  courses,
  courseVersionRevisions,
  courseVersions,
  lessons,
  resourceEntity,
  resources,
  scormPackages,
  users,
} from "src/storage/schema";
import { toJsonbValue } from "src/utils/jsonb";

import { WORDING_UPDATE_KINDS } from "./comparison/course-version-comparison.constants";
import {
  chaptersOfCourseVersion,
  COURSE_VERSION_VIEWERS,
  courseVersionMinorAt,
} from "./course-version.sql";

import type { VersionWordingUpdate } from "./comparison/course-version-comparison.types";
import type {
  CompletedRunVersionQuery,
  CourseLocalesUpdate,
  CourseVersionRevisionInsert,
  DraftVersionPublication,
  PublishedCourseVersionInsert,
  QuestionPartTable,
} from "./course-version.types";
import type { Column, SQL, Table } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

@Injectable()
export class CourseVersionRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async insertPublishedVersion(
    { courseId, major, minor, publishedById }: PublishedCourseVersionInsert,
    dbInstance: DatabasePg = this.db,
  ) {
    const [createdVersion] = await dbInstance
      .insert(courseVersions)
      .values({
        courseId,
        status: COURSE_VERSION_STATUSES.PUBLISHED,
        major,
        minor,
        publishedById,
        publishedAt: sql`CURRENT_TIMESTAMP`,
      })
      .returning({ id: courseVersions.id });

    return createdVersion;
  }

  async findLatestPublishedVersionId(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [latestVersion] = await dbInstance
      .select({ id: courseVersions.id })
      .from(courseVersions)
      .where(
        and(
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.PUBLISHED),
        ),
      )
      .orderBy(desc(courseVersions.major))
      .limit(1);

    return latestVersion?.id;
  }

  async findDraftVersionId(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [draftVersion] = await dbInstance
      .select({ id: courseVersions.id })
      .from(courseVersions)
      .where(
        and(
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.DRAFT),
        ),
      );

    return draftVersion?.id;
  }

  async findVersionById(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [version] = await dbInstance
      .select(this.versionSummaryColumns())
      .from(courseVersions)
      .where(eq(courseVersions.id, versionId));

    return version;
  }

  /**
   * Locks a version against publishing or discarding while content is written to it, and reads its
   * status as of the lock, so the write sees whether the version is still a draft.
   */
  async lockVersionForContentWrite(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [version] = await dbInstance
      .select(this.versionSummaryColumns())
      .from(courseVersions)
      .where(eq(courseVersions.id, versionId))
      .for("share");

    return version;
  }

  /** Waits for content writes in progress on the version and holds new ones until the end. */
  async lockVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance
      .select({ id: courseVersions.id })
      .from(courseVersions)
      .where(eq(courseVersions.id, versionId))
      .for("update");
  }

  async findVersionOfChapter(chapterId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [version] = await dbInstance
      .select(this.versionSummaryColumns())
      .from(chapters)
      .innerJoin(courseVersions, eq(courseVersions.id, chapters.courseVersionId))
      .where(eq(chapters.id, chapterId));

    return version;
  }

  async findVersionOfLesson(lessonId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [version] = await dbInstance
      .select(this.versionSummaryColumns())
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .innerJoin(courseVersions, eq(courseVersions.id, chapters.courseVersionId))
      .where(eq(lessons.id, lessonId));

    return version;
  }

  /** Whether a learner has started the version: a run on it is completed or has progress. */
  async hasStartedLearnerRuns(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [startedRun] = await dbInstance
      .select({ id: courseLearningStates.id })
      .from(courseLearningStates)
      .where(
        and(
          eq(courseLearningStates.courseVersionId, versionId),
          learningStateStarted(courseLearningStates),
        ),
      )
      .limit(1);

    return Boolean(startedRun);
  }

  /** Waits for learners' in-flight progress writes and holds new ones until the transaction ends. */
  async lockCourseLearningWrites(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance.execute(
      sql`SELECT pg_advisory_xact_lock(${courseLearningWritesLock(courseId)})`,
    );
  }

  /** Puts the course's open runs that no learner has started on the given version. */
  async moveUnstartedRunsToVersion(
    courseId: UUIDType,
    versionId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(courseLearningStates)
      .set({ courseVersionId: versionId })
      .where(
        and(
          eq(courseLearningStates.courseId, courseId),
          ne(courseLearningStates.courseVersionId, versionId),
          openLearningState(courseLearningStates),
          not(learningStateStarted(courseLearningStates)),
        ),
      );
  }

  async lockCourse(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [course] = await dbInstance
      .select(this.versionedCourseColumns())
      .from(courses)
      .where(eq(courses.id, courseId))
      .for("update");

    return course;
  }

  async findCourseVersioningSubject(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [course] = await dbInstance
      .select(this.versionedCourseColumns())
      .from(courses)
      .where(eq(courses.id, courseId));

    return course;
  }

  async findLatestPublishedVersion(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [latestVersion] = await dbInstance
      .select({
        id: courseVersions.id,
        major: courseVersions.major,
        minor: courseVersions.minor,
        publishedAt: courseVersions.publishedAt,
        sourceCourseVersionId: courseVersions.sourceCourseVersionId,
      })
      .from(courseVersions)
      .where(
        and(
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.PUBLISHED),
        ),
      )
      .orderBy(desc(courseVersions.major))
      .limit(1);

    return latestVersion;
  }

  async findDraftVersion(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [draftVersion] = await dbInstance
      .select({
        id: courseVersions.id,
        createdAt: courseVersions.createdAt,
        pendingAvailableLocales: courseVersions.pendingAvailableLocales,
      })
      .from(courseVersions)
      .where(
        and(
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.DRAFT),
        ),
      );

    return draftVersion;
  }

  async insertDraftVersion(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const [draftVersion] = await dbInstance
      .insert(courseVersions)
      .values({ courseId, status: COURSE_VERSION_STATUSES.DRAFT })
      .returning({ id: courseVersions.id });

    return draftVersion;
  }

  async publishDraftVersion(
    { versionId, major, publishedById }: DraftVersionPublication,
    dbInstance: DatabasePg = this.db,
  ) {
    const [publishedVersion] = await dbInstance
      .update(courseVersions)
      .set({
        status: COURSE_VERSION_STATUSES.PUBLISHED,
        major,
        minor: 0,
        publishedById,
        publishedAt: sql`CURRENT_TIMESTAMP`,
        pendingAvailableLocales: null,
      })
      .where(
        and(
          eq(courseVersions.id, versionId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.DRAFT),
        ),
      )
      .returning({
        id: courseVersions.id,
        major: courseVersions.major,
        minor: courseVersions.minor,
        publishedAt: courseVersions.publishedAt,
      });

    return publishedVersion;
  }

  async updatePendingAvailableLocales(
    versionId: UUIDType,
    pendingAvailableLocales: SupportedLanguages[],
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(courseVersions)
      .set({ pendingAvailableLocales })
      .where(eq(courseVersions.id, versionId));
  }

  /** Sets the course's languages; course texts in the removed languages are dropped. */
  async updateCourseLocales(
    { courseId, availableLocales, removedLanguages }: CourseLocalesUpdate,
    dbInstance: DatabasePg = this.db,
  ) {
    const withoutRemovedLanguages = (localizedColumn: AnyPgColumn) =>
      removedLanguages.reduce<SQL>(
        (localizedValue, language) => deleteJsonbField(localizedValue, language),
        sql`${localizedColumn}`,
      );

    await dbInstance
      .update(courses)
      .set({
        availableLocales,
        title: withoutRemovedLanguages(courses.title),
        description: withoutRemovedLanguages(courses.description),
        learningOutcomes: withoutRemovedLanguages(courses.learningOutcomes),
      })
      .where(eq(courses.id, courseId));
  }

  async deleteVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance.delete(courseVersions).where(eq(courseVersions.id, versionId));
  }

  /**
   * Removes the draft's links to resources and archives the resource rows the draft copy made:
   * rows created in the transaction that started the draft that nothing outside the draft links
   * to. Library assets, including ones uploaded while the draft was open, stay as they are; the
   * stored files are shared and stay too.
   */
  async releaseResourcesOfDraft(draft: { id: UUIDType }, dbInstance: DatabasePg = this.db) {
    const draftStartedAt = dbInstance
      .select({ createdAt: courseVersions.createdAt })
      .from(courseVersions)
      .where(eq(courseVersions.id, draft.id));
    const draftLessonIds = this.versionLessonIds(draft.id, dbInstance);
    const draftQuestionIds = dbInstance
      .select({ id: assessmentQuestions.id })
      .from(assessmentQuestions)
      .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
      .where(inArray(assessments.lessonId, draftLessonIds));
    const isDraftRelation = or(
      inArray(resourceEntity.entityId, draftLessonIds),
      inArray(resourceEntity.entityId, draftQuestionIds),
    );
    const otherRelation = alias(resourceEntity, "other_relation");
    const linkedOutsideDraft = dbInstance
      .select({ id: otherRelation.id })
      .from(otherRelation)
      .where(
        and(
          eq(otherRelation.resourceId, resources.id),
          not(inArray(otherRelation.entityId, draftLessonIds)),
          not(inArray(otherRelation.entityId, draftQuestionIds)),
        ),
      );
    const draftResourceIds = dbInstance
      .select({ id: resourceEntity.resourceId })
      .from(resourceEntity)
      .where(isDraftRelation);

    await dbInstance
      .update(resources)
      .set({ archived: true })
      .where(
        and(
          inArray(resources.id, draftResourceIds),
          eq(resources.createdAt, sql`(${draftStartedAt})`),
          notExists(linkedOutsideDraft),
        ),
      );
    await dbInstance.delete(resourceEntity).where(isDraftRelation);
  }

  /** Removes the version's SCORM package rows; the stored packages are shared and stay. */
  async deleteScormPackagesOfVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance
      .delete(scormPackages)
      .where(
        and(
          eq(scormPackages.entityType, SCORM_PACKAGE_ENTITY_TYPE.LESSON),
          inArray(scormPackages.entityId, this.versionLessonIds(versionId, dbInstance)),
        ),
      );
  }

  async refreshCourseChapterCount(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    const publishedChapterCount = dbInstance
      .select({ value: count() })
      .from(chapters)
      .where(chaptersOfCourseVersion(courseId, COURSE_VERSION_VIEWERS.PUBLISHED));

    await dbInstance
      .update(courses)
      .set({ chapterCount: sql<number>`(${publishedChapterCount})` })
      .where(eq(courses.id, courseId));
  }

  /**
   * Locks the version's chapters, so edits saved to them wait for the caller's transaction. Lock
   * chapters, then lessons, then questions, in that order.
   */
  async lockChaptersOfVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance
      .select({ id: chapters.id })
      .from(chapters)
      .where(eq(chapters.courseVersionId, versionId))
      .for("update");
  }

  async lockLessonsOfVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance
      .select({ id: lessons.id })
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .where(eq(chapters.courseVersionId, versionId))
      .for("update", { of: lessons });
  }

  async lockQuestionsOfVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance
      .select({ id: assessmentQuestions.id })
      .from(assessmentQuestions)
      .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
      .where(inArray(assessments.lessonId, this.versionLessonIds(versionId, dbInstance)))
      .for("update", { of: assessmentQuestions });
  }

  async lockAssessmentsOfVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance
      .select({ id: assessments.id })
      .from(assessments)
      .where(inArray(assessments.lessonId, this.versionLessonIds(versionId, dbInstance)))
      .for("update");
  }

  async lockQuestionPartsOfVersion(
    questionPartTable: QuestionPartTable,
    versionId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .select({ questionId: questionPartTable.questionId })
      .from(questionPartTable)
      .where(inArray(questionPartTable.questionId, this.versionQuestionIds(versionId, dbInstance)))
      .for("update");
  }

  async lockFeedbackRangesOfVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance
      .select({ id: assessmentFeedbackRanges.id })
      .from(assessmentFeedbackRanges)
      .innerJoin(assessments, eq(assessments.id, assessmentFeedbackRanges.assessmentId))
      .where(inArray(assessments.lessonId, this.versionLessonIds(versionId, dbInstance)))
      .for("update", { of: assessmentFeedbackRanges });
  }

  async lockBlankAnswerSetsOfVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    await dbInstance
      .select({ blankId: assessmentQuestionBlankAnswerSets.blankId })
      .from(assessmentQuestionBlankAnswerSets)
      .innerJoin(
        assessmentQuestionBlanks,
        eq(assessmentQuestionBlanks.id, assessmentQuestionBlankAnswerSets.blankId),
      )
      .where(
        inArray(
          assessmentQuestionBlanks.questionId,
          this.versionQuestionIds(versionId, dbInstance),
        ),
      )
      .for("update", { of: assessmentQuestionBlankAnswerSets });
  }

  async findLessonIdsOfVersion(versionId: UUIDType, dbInstance: DatabasePg = this.db) {
    const versionLessons = await this.versionLessonIds(versionId, dbInstance);

    return versionLessons.map(({ id }) => id);
  }

  private versionQuestionIds(versionId: UUIDType, dbInstance: DatabasePg) {
    return dbInstance
      .select({ id: assessmentQuestions.id })
      .from(assessmentQuestions)
      .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
      .where(inArray(assessments.lessonId, this.versionLessonIds(versionId, dbInstance)));
  }

  private versionLessonIds(versionId: UUIDType, dbInstance: DatabasePg) {
    return dbInstance
      .select({ id: lessons.id })
      .from(lessons)
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .where(eq(chapters.courseVersionId, versionId));
  }

  /**
   * Writes one wording field of a row of the current version, as a wording publish does. Localized
   * fields change only the translations that differ.
   */
  async updateWordingField(update: VersionWordingUpdate, dbInstance: DatabasePg = this.db) {
    const valuesFor = (table: Table) => ({
      [update.column]: this.wordingColumnValue(getTableColumns(table)[update.column], update),
    });
    const { rowId } = update;

    await match(update.source)
      .with("chapters", () =>
        dbInstance.update(chapters).set(valuesFor(chapters)).where(eq(chapters.id, rowId)),
      )
      .with("lessons", () =>
        dbInstance.update(lessons).set(valuesFor(lessons)).where(eq(lessons.id, rowId)),
      )
      .with("questions", () =>
        dbInstance
          .update(assessmentQuestions)
          .set(valuesFor(assessmentQuestions))
          .where(eq(assessmentQuestions.id, rowId)),
      )
      .with("options", () =>
        dbInstance
          .update(assessmentQuestionChoiceOptions)
          .set(valuesFor(assessmentQuestionChoiceOptions))
          .where(eq(assessmentQuestionChoiceOptions.id, rowId)),
      )
      .with("assessmentQuestionTrueFalseStatements", () =>
        dbInstance
          .update(assessmentQuestionTrueFalseStatements)
          .set(valuesFor(assessmentQuestionTrueFalseStatements))
          .where(eq(assessmentQuestionTrueFalseStatements.id, rowId)),
      )
      .with("assessmentQuestionScaleOptions", () =>
        dbInstance
          .update(assessmentQuestionScaleOptions)
          .set(valuesFor(assessmentQuestionScaleOptions))
          .where(eq(assessmentQuestionScaleOptions.id, rowId)),
      )
      .with("assessmentQuestionDragAndDropOptions", () =>
        dbInstance
          .update(assessmentQuestionDragAndDropOptions)
          .set(valuesFor(assessmentQuestionDragAndDropOptions))
          .where(eq(assessmentQuestionDragAndDropOptions.id, rowId)),
      )
      .with("assessmentQuestionMatchingPairs", () =>
        dbInstance
          .update(assessmentQuestionMatchingPairs)
          .set(valuesFor(assessmentQuestionMatchingPairs))
          .where(eq(assessmentQuestionMatchingPairs.id, rowId)),
      )
      .with("assessmentFeedbackRanges", () =>
        dbInstance
          .update(assessmentFeedbackRanges)
          .set(valuesFor(assessmentFeedbackRanges))
          .where(eq(assessmentFeedbackRanges.id, rowId)),
      )
      .exhaustive();
  }

  private wordingColumnValue(column: Column, update: VersionWordingUpdate) {
    return match(update)
      .with({ kind: WORDING_UPDATE_KINDS.TEXT }, ({ text }) => text)
      .with({ kind: WORDING_UPDATE_KINDS.TRANSLATIONS }, ({ changedTranslations }) =>
        Object.entries(changedTranslations).reduce<SQL>(
          (localizedValue, [language, text]) =>
            text === null
              ? deleteJsonbField(localizedValue, language)
              : (setJsonbField(localizedValue, language, text, true, true) ?? localizedValue),
          sql`${column}`,
        ),
      )
      .exhaustive();
  }

  /** Records which version of a shared course's source this version mirrors. */
  async updateSourceCourseVersionId(
    versionId: UUIDType,
    sourceCourseVersionId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    await dbInstance
      .update(courseVersions)
      .set({ sourceCourseVersionId })
      .where(eq(courseVersions.id, versionId));
  }

  async updateVersionMinor(versionId: UUIDType, minor: number, dbInstance: DatabasePg = this.db) {
    await dbInstance.update(courseVersions).set({ minor }).where(eq(courseVersions.id, versionId));
  }

  async insertRevision(revision: CourseVersionRevisionInsert, dbInstance: DatabasePg = this.db) {
    await dbInstance.insert(courseVersionRevisions).values({
      ...revision,
      changes: toJsonbValue(revision.changes),
      publishedAt: sql`CURRENT_TIMESTAMP`,
    });
  }

  /**
   * The version of the learner's completed current run, with when that version was published and
   * the minor number it had when the learner completed it.
   */
  async findCompletedRunVersion(
    { courseId, studentId, completedAt }: CompletedRunVersionQuery,
    dbInstance: DatabasePg = this.db,
  ) {
    const [completedRunVersion] = await dbInstance
      .select({
        id: courseVersions.id,
        major: courseVersions.major,
        minor: courseVersionMinorAt(courseVersions.id, completedAt.toISOString()),
        publishedAt: courseVersions.publishedAt,
      })
      .from(courseLearningStates)
      .innerJoin(courseVersions, eq(courseVersions.id, courseLearningStates.courseVersionId))
      .where(
        and(
          eq(courseLearningStates.courseId, courseId),
          eq(courseLearningStates.studentId, studentId),
          eq(courseLearningStates.kind, COURSE_LEARNING_STATE_KINDS.CURRENT),
        ),
      );

    return completedRunVersion;
  }

  async findPublishedVersionsWithPublisher(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    return dbInstance
      .select({
        id: courseVersions.id,
        major: courseVersions.major,
        minor: courseVersions.minor,
        publishedAt: courseVersions.publishedAt,
        publishedByName: this.publisherName(),
      })
      .from(courseVersions)
      .leftJoin(users, eq(users.id, courseVersions.publishedById))
      .where(
        and(
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.PUBLISHED),
        ),
      )
      .orderBy(desc(courseVersions.major));
  }

  async findRevisionsOfCourse(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    return dbInstance
      .select({
        courseVersionId: courseVersionRevisions.courseVersionId,
        minor: courseVersionRevisions.minor,
        publishedAt: courseVersionRevisions.publishedAt,
        publishedByName: this.publisherName(),
      })
      .from(courseVersionRevisions)
      .innerJoin(courseVersions, eq(courseVersions.id, courseVersionRevisions.courseVersionId))
      .leftJoin(users, eq(users.id, courseVersionRevisions.publishedById))
      .where(eq(courseVersions.courseId, courseId))
      .orderBy(desc(courseVersionRevisions.minor));
  }

  /** Learners whose open run (in progress, completed or repeating) is on each version. */
  async countLearnersPerVersion(courseId: UUIDType, dbInstance: DatabasePg = this.db) {
    return dbInstance
      .select({
        courseVersionId: courseLearningStates.courseVersionId,
        learnerCount: sql<number>`count(distinct ${courseLearningStates.studentId})::int`,
      })
      .from(courseLearningStates)
      .where(
        and(
          eq(courseLearningStates.courseId, courseId),
          ne(courseLearningStates.kind, COURSE_LEARNING_STATE_KINDS.CLOSED),
        ),
      )
      .groupBy(courseLearningStates.courseVersionId);
  }

  async findPublishedVersionOfCourse(
    courseId: UUIDType,
    versionId: UUIDType,
    dbInstance: DatabasePg = this.db,
  ) {
    const [version] = await dbInstance
      .select({
        id: courseVersions.id,
        major: courseVersions.major,
        minor: courseVersions.minor,
        publishedAt: courseVersions.publishedAt,
      })
      .from(courseVersions)
      .where(
        and(
          eq(courseVersions.id, versionId),
          eq(courseVersions.courseId, courseId),
          eq(courseVersions.status, COURSE_VERSION_STATUSES.PUBLISHED),
        ),
      );

    return version;
  }

  private publisherName() {
    return sql<string | null>`NULLIF(TRIM(CONCAT(${users.firstName}, ' ', ${users.lastName})), '')`;
  }

  private versionedCourseColumns() {
    return {
      id: courses.id,
      availableLocales: courses.availableLocales,
      authorId: courses.authorId,
      baseLanguage: courses.baseLanguage,
      courseType: courses.courseType,
      originType: courses.originType,
    };
  }

  private versionSummaryColumns() {
    return {
      id: courseVersions.id,
      courseId: courseVersions.courseId,
      status: courseVersions.status,
      major: courseVersions.major,
    };
  }
}
