import { USER_ROLE } from "~/config/userRoles";

import { RICH_TEXT_HANDLES } from "../../data/common/handles";
import { COURSE_TOC_HANDLES } from "../../data/courses/handles";
import { CURRICULUM_TEST_DATA } from "../../data/curriculum/curriculum.data";
import { LEARNING_HANDLES, LESSON_PROTOTYPE_HANDLES } from "../../data/learning/handles";
import { expect, test } from "../../fixtures/test.fixture";
import { fillRichTextEditorFlow } from "../../flows/courses/editor.flow";
import { openInlineBlockMenuFlow } from "../../flows/curriculum/open-inline-block-menu.flow";
import { insertAssetFromOpenLibraryFlow } from "../../flows/curriculum/upload-content-resource.flow";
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
    await expect(heading).toHaveAttribute("contenteditable", "plaintext-only");
    await expect(heading).toHaveText(title);
    await expect(page.getByTestId(LEARNING_HANDLES.NEW_LESSON)).toHaveCount(0);
    await expect(page.getByTestId(LEARNING_HANDLES.ADD_LESSON).first()).toBeAttached();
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
    await heading.hover();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_ADD_BLOCK)).toHaveCount(0);
    await openInlineBlockMenuFlow(page);
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_BLOCK_MENU)).toBeInViewport({
      ratio: 0.99,
    });
    for (const type of ["image", "video", "assetLibrary"]) {
      await expect(page.getByTestId(LEARNING_HANDLES.inlineBlockOption(type))).toBeVisible();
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

test("an author can change a saved quiz question on the lesson page without a mock assistant", async ({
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
    await expect(page.getByTestId(LEARNING_HANDLES.QUIZ_FORM)).toHaveCount(0);
    await expect(page.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveText(
      lessons.quizLesson.title,
    );
    await expect(page.getByTestId(LEARNING_HANDLES.ENTER_LEARNING_MODE)).toBeEnabled();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_EDITOR)).toBeVisible();
    await expect(page.getByTestId(LEARNING_HANDLES.QUIZ_SETTINGS).first()).toBeVisible();
    await expect(page.getByTestId(LEARNING_HANDLES.QUIZ_INSERT).first()).toBeVisible();
    await expect(page.getByTestId(LEARNING_HANDLES.QUIZ_TOOLBAR).first()).toBeVisible();
    await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.QUIZ_AI_PANEL)).toHaveCount(0);
    const question = page.getByTestId(LEARNING_HANDLES.QUIZ_QUESTION_TITLE).first();
    await question.fill("Which answer is correct now?");
    await question.blur();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_STATUS)).toHaveAttribute(
      "data-state",
      "saved",
    );
    await page.reload();
    await expect(question).toHaveText("Which answer is correct now?");
    await page.getByTestId(LEARNING_HANDLES.ENTER_LEARNING_MODE).click();
    await expect(page.getByTestId(LEARNING_HANDLES.QUIZ_FORM)).toBeVisible();
    await expect(page.getByTestId(LEARNING_HANDLES.QUIZ_SETTINGS)).toHaveCount(0);
    await expect(page.getByTestId(LEARNING_HANDLES.ADD_LESSON)).toHaveCount(0);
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
    await expect(page.getByTestId(LEARNING_HANDLES.ADD_LESSON).first()).toBeAttached();
    await row.click();
    await expect(page.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveAttribute(
      "contenteditable",
      "plaintext-only",
    );
    const content = page.getByTestId(RICH_TEXT_HANDLES.CONTENT);
    const image = content.getByRole("img");
    await expect(image).toHaveAttribute("src", imagePath);
    await image.hover();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_BLOCK_MOVE_UP)).toBeVisible();
    await expect(page.getByTestId(LEARNING_HANDLES.MEDIA_EDIT).first()).toBeVisible();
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
    await expect(image).toHaveAttribute("src", imagePath);
  });
});

test("an uploaded block can be inserted and replaced without overwriting adjacent paragraphs", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const { path } = await arrangeInlineLesson({
      cleanup,
      factories,
      title: `Media ${Date.now()}`,
      description: "<p>First line</p><p>Second line</p>",
    });
    await page.goto(path);
    await expect(page.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveAttribute(
      "contenteditable",
      "plaintext-only",
    );
    const content = page.getByTestId(RICH_TEXT_HANDLES.CONTENT);
    const image = content.getByRole("img");
    const status = page.getByTestId(LEARNING_HANDLES.INLINE_STATUS);
    await openInlineBlockMenuFlow(page);
    await page.getByTestId(LEARNING_HANDLES.inlineBlockOption("image")).click();
    await insertAssetFromOpenLibraryFlow(page, CURRICULUM_TEST_DATA.files.image);
    await expect(image).toHaveAttribute("alt", "content-image.png");
    await expect(status).toHaveAttribute("data-state", "saved");
    await page.reload();
    await expect(image).toHaveAttribute("alt", "content-image.png");
    await image.hover();
    await page.getByTestId(LEARNING_HANDLES.MEDIA_EDIT).click();
    await insertAssetFromOpenLibraryFlow(page, CURRICULUM_TEST_DATA.files.quizPhotoSingleChoice);
    await expect(image).toHaveAttribute("alt", "quiz-photo-single-choice.png");
    await expect(status).toHaveAttribute("data-state", "saved");
    await page.reload();
    await expect(image).toHaveCount(1);
    await expect(image).toHaveAttribute("alt", "quiz-photo-single-choice.png");
    await expect
      .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
      .toBeGreaterThan(0);
    await expect(content.getByRole("paragraph")).toHaveText(["First line", "Second line"]);
  });
});
