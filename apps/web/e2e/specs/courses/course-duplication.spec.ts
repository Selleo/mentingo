import { USER_ROLE } from "~/config/userRoles";

import { COURSE_TAB_VALUES, EDIT_COURSE_PAGE_HANDLES } from "../../data/courses/handles";
import { CURRICULUM_HANDLES } from "../../data/curriculum/handles";
import {
  COURSE_DUPLICATION_DATA,
  COURSE_DUPLICATION_LOCK_CASES,
} from "../../data/test-data/course-duplication.data";
import { expect, test } from "../../fixtures/test.fixture";
import { duplicateCourseFromListFlow } from "../../flows/courses/duplicate-course-from-list.flow";
import { filterCoursesFlow } from "../../flows/courses/filter-courses.flow";
import { mockCourseDuplicationJobFlow } from "../../flows/courses/mock-course-duplication.flow";
import { openCoursesPageFlow } from "../../flows/courses/open-courses-page.flow";
import { openDuplicatedCourseEditorFlow } from "../../flows/courses/open-duplicated-course-editor.flow";
import { openEditCoursePageFlow } from "../../flows/courses/open-edit-course-page.flow";

test("admin duplicates a course and edits the copied curriculum once the copy is ready", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const categoryFactory = factories.createCategoryFactory();
    const courseFactory = factories.createCourseFactory();
    const curriculumFactory = factories.createCurriculumFactory();
    const prefix = `duplicate-course-${Date.now()}`;
    const category = await categoryFactory.create(`Duplicate Course Category ${Date.now()}`);
    const course = await courseFactory.create({
      title: prefix,
      categoryId: category.id,
      status: "draft",
    });

    cleanup.add(async () => {
      await courseFactory.delete(course.id);
      await categoryFactory.delete(category.id);
    });

    const chapter = await curriculumFactory.createChapter({
      courseId: course.id,
      title: `${prefix}-chapter`,
    });
    await curriculumFactory.createContentLesson(course.id, {
      chapterId: chapter.id,
      title: `${prefix}-lesson`,
    });

    await openCoursesPageFlow(page);
    await filterCoursesFlow(page, { title: prefix });
    const copiedCourseId = await duplicateCourseFromListFlow(page, course.id);

    cleanup.add(async () => {
      await courseFactory.delete(copiedCourseId);
    });

    await expect
      .poll(() =>
        new URL(page.url()).searchParams.has(COURSE_DUPLICATION_DATA.duplicationJobIdParam),
      )
      .toBe(false);
    await expect(
      page.getByTestId(EDIT_COURSE_PAGE_HANDLES.DUPLICATION_PROCESSING_NOTICE),
    ).toBeHidden();

    const copiedCourse = await courseFactory.getById(copiedCourseId);
    const [copiedChapter] = copiedCourse.chapters;
    expect(copiedCourse).toMatchObject({
      title: `${prefix} ${COURSE_DUPLICATION_DATA.englishCopySuffix}`,
      status: "draft",
      chapters: [{ title: chapter.title }],
    });

    await openEditCoursePageFlow(page, copiedCourseId, COURSE_TAB_VALUES.CURRICULUM);
    await expect(page.getByTestId(CURRICULUM_HANDLES.chapterCard(copiedChapter.id))).toContainText(
      chapter.title,
    );
    await expect(page.getByTestId(CURRICULUM_HANDLES.ADD_CHAPTER_BUTTON)).toBeVisible();
  });
});

for (const lockCase of COURSE_DUPLICATION_LOCK_CASES) {
  test(`course editor locks the curriculum of a copy whose duplication ${lockCase.jobState}`, async ({
    cleanup,
    factories,
    withWorkerPage,
  }) => {
    await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
      const categoryFactory = factories.createCategoryFactory();
      const courseFactory = factories.createCourseFactory();
      const curriculumFactory = factories.createCurriculumFactory();
      const prefix = `duplication-lock-${Date.now()}`;
      const category = await categoryFactory.create(`Duplication Lock Category ${Date.now()}`);
      const course = await courseFactory.create({
        title: prefix,
        categoryId: category.id,
        status: "draft",
      });

      cleanup.add(async () => {
        await courseFactory.delete(course.id);
        await categoryFactory.delete(category.id);
      });

      const chapter = await curriculumFactory.createChapter({
        courseId: course.id,
        title: `${prefix}-chapter`,
      });
      const duplicationJobId = `${prefix}-job`;

      await mockCourseDuplicationJobFlow(page, {
        jobId: duplicationJobId,
        state: lockCase.state,
        failedReason: lockCase.failedReason,
      });
      await openDuplicatedCourseEditorFlow(page, course.id, duplicationJobId);

      await expect(page.getByTestId(lockCase.shownNotice)).toBeVisible();
      await expect(page.getByTestId(lockCase.hiddenNotice)).toBeHidden();
      await expect(page.getByTestId(CURRICULUM_HANDLES.chapterCard(chapter.id))).toBeHidden();
      await expect(page.getByTestId(CURRICULUM_HANDLES.ADD_CHAPTER_BUTTON)).toBeHidden();
      expect(
        new URL(page.url()).searchParams.get(COURSE_DUPLICATION_DATA.duplicationJobIdParam),
      ).toBe(duplicationJobId);
    });
  });
}
