import { USER_ROLE } from "~/config/userRoles";

import { RICH_TEXT_HANDLES } from "../../data/common/handles";
import { COURSE_TOC_HANDLES } from "../../data/courses/handles";
import { LEARNING_HANDLES, LESSON_PROTOTYPE_HANDLES } from "../../data/learning/handles";
import { expect, test } from "../../fixtures/test.fixture";
import { fillRichTextEditorFlow } from "../../flows/courses/editor.flow";
import { openInlineBlockMenuFlow } from "../../flows/curriculum/open-inline-block-menu.flow";
import { openCourseOverviewFlow } from "../../flows/learning/open-course-overview.flow";
import { createSingleChoiceQuizLessonCourse } from "../../utils/learning-courses";

import { arrangeInlineLesson } from "./curriculum-test-helpers";

test("an author can add a heading on a narrow screen without opening any prototype tools", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const title = `Narrow lesson with a long title that wraps to several lines ${Date.now()}`;
    const { path, chapter } = await arrangeInlineLesson({ cleanup, factories, title });
    await page.setViewportSize({ width: 375, height: 812 });
    // A bookmarked prototype URL must still open the saved document.
    await page.goto(`${path}?draftLesson=quiz&draftChapter=${chapter.id}`);
    const heading = page.getByTestId(LEARNING_HANDLES.LESSON_TITLE);
    await expect(heading).toBeEditable();
    await expect(heading).toHaveValue(title);
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.NEW_LESSON)).toHaveCount(0);
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.ADD_LESSON)).toHaveCount(0);
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.AI_PANEL)).toHaveCount(0);
    await expect(page.getByTestId(RICH_TEXT_HANDLES.ASSET_LIBRARY_BUTTON)).toHaveCount(0);
    await expect
      .poll(() => heading.evaluate((field) => field.scrollHeight - field.clientHeight))
      .toBeLessThanOrEqual(1);

    await fillRichTextEditorFlow(page, LEARNING_HANDLES.INLINE_EDITOR, "Body text");
    const content = page.getByTestId(RICH_TEXT_HANDLES.CONTENT);
    await content.getByRole("paragraph").first().hover();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_BLOCK_MOVE_UP)).toBeVisible();
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.BLOCK_AI)).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+a");
    await expect
      .poll(() => page.evaluate(() => window.getSelection()?.toString()))
      .toContain("Body text");
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.SELECTION_COMMENT)).toHaveCount(0);
    await page.keyboard.press("ArrowRight");
    await page.getByTestId(LEARNING_HANDLES.INLINE_EDITOR).getByRole("toolbar").first().hover();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_ADD_BLOCK)).toHaveCount(0);
    await openInlineBlockMenuFlow(page);
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_BLOCK_MENU)).toBeInViewport({
      ratio: 0.99,
    });
    for (const type of ["image", "video", "assetLibrary"]) {
      await expect(page.getByTestId(LEARNING_HANDLES.inlineBlockOption(type))).toHaveCount(0);
    }

    await page.getByTestId(LEARNING_HANDLES.inlineBlockOption("h2")).click();
    await page.keyboard.insertText("First heading");
    await expect(content.getByRole("heading", { level: 2 })).toHaveText("First heading");
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_STATUS)).toHaveAttribute(
      "data-state",
      "saved",
    );
    await page.reload();
    await expect(content.getByRole("heading", { level: 2 })).toHaveText("First heading");
    await expect(content.getByRole("paragraph")).toHaveText("Body text");
  });
});

test("an author can view a saved quiz without local quiz or assistant controls", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  const { courseId, lessons } = await createSingleChoiceQuizLessonCourse({
    cleanup,
    factories,
    withWorkerPage,
    prefix: `quiz-view-${Date.now()}`,
  });
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    await page.goto(`/course/${courseId}/lesson/${lessons.quizLesson.id}`);
    await expect(page.getByTestId(LEARNING_HANDLES.QUIZ_FORM)).toBeVisible();
    await expect(page.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveText(
      lessons.quizLesson.title,
    );
    await expect(page.getByTestId(LEARNING_HANDLES.ENTER_LEARNING_MODE)).toBeEnabled();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_EDITOR)).toHaveCount(0);
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.QUIZ_SETTINGS)).toHaveCount(0);
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.QUIZ_INSERT)).toHaveCount(0);
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.QUIZ_TOOLBAR)).toHaveCount(0);
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.QUIZ_AI_PANEL)).toHaveCount(0);
  });
});

test("an author opening a lesson from the outline can edit text and preserve an existing image", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page, origin }) => {
    const title = `image-lesson-${Date.now()}`;
    const imagePath = new URL("/example/diagram.png", origin).href;
    const { course, chapter, lesson } = await arrangeInlineLesson({
      cleanup,
      factories,
      title,
      description: `<p>First line</p><div data-node-type="image" data-src="${imagePath}" data-alt="Diagram"></div><p>Last line</p>`,
    });
    await openCourseOverviewFlow(page, course.id);
    await page.getByTestId(COURSE_TOC_HANDLES.chapter(chapter.id)).click();
    const row = page.getByTestId(COURSE_TOC_HANDLES.lesson(lesson.id));
    await expect(row).toBeVisible();
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.ADD_LESSON)).toHaveCount(0);
    await row.click();
    await expect(page.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toBeEditable();
    const content = page.getByTestId(RICH_TEXT_HANDLES.CONTENT);
    const image = content.getByRole("link");
    await expect(image).toHaveAttribute("href", imagePath);
    await image.hover();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_BLOCK_MOVE_UP)).toBeVisible();
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.MEDIA_EDIT)).toHaveCount(0);
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.BLOCK_AI)).toHaveCount(0);
    const first = content.getByRole("paragraph").first();
    await first.click();
    await page.keyboard.press("End");
    await page.keyboard.insertText(" updated");
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_STATUS)).toHaveAttribute(
      "data-state",
      "saved",
    );
    await page.reload();
    await expect(first).toHaveText("First line updated");
    await expect(image).toHaveAttribute("href", imagePath);
  });
});
