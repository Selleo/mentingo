import { USER_ROLE } from "~/config/userRoles";

import { LEARNING_HANDLES, LESSON_EDIT_MODE_HANDLES } from "../../data/learning/handles";
import { expect, test } from "../../fixtures/test.fixture";
import { selfEnrollCourseFlow } from "../../flows/courses/self-enroll-course.flow";
import { insertInlineLessonHeadingFlow } from "../../flows/learning/insert-inline-lesson-heading.flow";
import { arrangeCurriculumChapter } from "../curriculum/curriculum-test-helpers";

test("course editor adds a heading to a content lesson from the lesson page and learners see it without edit controls", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  const prefix = `inline-edit-${Date.now()}`;
  const headingText = `${prefix}-heading`;
  let courseId = "";
  let lessonId = "";

  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const { course, chapter, courseFactory } = await arrangeCurriculumChapter({
      cleanup,
      factories,
      title: prefix,
    });
    courseId = course.id;
    const lesson = await factories.createCurriculumFactory().createContentLesson(course.id, {
      chapterId: chapter.id,
      title: `${prefix}-lesson`,
      description: `<p>${prefix} first paragraph</p><p>${prefix} second paragraph</p>`,
    });
    lessonId = lesson.id;

    await page.goto(`/course/${courseId}/lesson/${lessonId}`);
    await page.getByTestId(LESSON_EDIT_MODE_HANDLES.EDIT_CONTENT_BUTTON).click();
    await expect(page.getByTestId(LESSON_EDIT_MODE_HANDLES.EDITOR)).toBeVisible();

    await insertInlineLessonHeadingFlow(page, { level: 2, text: headingText });
    await page.getByTestId(LESSON_EDIT_MODE_HANDLES.SAVE_BUTTON).click();
    await expect(page.getByTestId(LESSON_EDIT_MODE_HANDLES.SAVE_BUTTON)).toBeDisabled();

    // Draft courses cannot enter learning mode, so this only leaves edit mode.
    await page.getByTestId(LESSON_EDIT_MODE_HANDLES.LEARNING_MODE_BUTTON).click();
    await expect(page.getByTestId(LESSON_EDIT_MODE_HANDLES.EDIT_CONTENT_BUTTON)).toBeVisible();
    await expect(page.locator("h2", { hasText: headingText })).toBeVisible();

    await page.reload();
    await expect(page.locator("h2", { hasText: headingText })).toBeVisible();

    await courseFactory.update(courseId, { status: "published", language: "en" });
    cleanup.add(async () => {
      await withWorkerPage(USER_ROLE.admin, async () => {
        await courseFactory.update(courseId, { status: "draft", language: "en" });
      });
    });
  });

  await withWorkerPage(USER_ROLE.student, async ({ page }) => {
    await selfEnrollCourseFlow(page, courseId);
    await page.goto(`/course/${courseId}/lesson/${lessonId}`);

    await expect(page.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toBeVisible();
    await expect(page.locator("h2", { hasText: headingText })).toBeVisible();
    await expect(page.getByTestId(LESSON_EDIT_MODE_HANDLES.EDIT_CONTENT_BUTTON)).toHaveCount(0);
  });
});
