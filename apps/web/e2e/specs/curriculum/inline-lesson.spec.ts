import { USER_ROLE } from "~/config/userRoles";

import { RICH_TEXT_HANDLES, TOAST_HANDLES } from "../../data/common/handles";
import { CONTENT_LESSON_FORM_HANDLES } from "../../data/curriculum/handles";
import { LEARNING_HANDLES, LESSON_PROTOTYPE_HANDLES } from "../../data/learning/handles";
import { expect, test } from "../../fixtures/test.fixture";
import { fillRichTextEditorFlow } from "../../flows/courses/editor.flow";
import { selfEnrollCourseFlow } from "../../flows/courses/self-enroll-course.flow";
import { fillContentLessonFormFlow } from "../../flows/curriculum/fill-content-lesson-form.flow";
import { mockInlineLessonWriteFailureFlow } from "../../flows/curriculum/mock-inline-lesson-write-failure.flow";
import { openCurriculumPageFlow } from "../../flows/curriculum/open-curriculum-page.flow";
import { openExistingLessonFlow } from "../../flows/curriculum/open-existing-lesson.flow";
import { goToNextLessonFlow } from "../../flows/learning/go-to-next-lesson.flow";

import { arrangeInlineLesson } from "./curriculum-test-helpers";

test("admin can cancel a rename and save a lesson title and body inline", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const title = `inline-${Date.now()}`;
    const { path, lesson } = await arrangeInlineLesson({ cleanup, factories, title });
    await page.goto(path);

    const heading = page.getByTestId(LEARNING_HANDLES.LESSON_TITLE);
    const status = page.getByTestId(LEARNING_HANDLES.INLINE_STATUS);
    await expect(heading).toHaveAttribute("contenteditable", "plaintext-only");
    await heading.fill("Cancelled");
    await heading.press("Escape");
    await expect(heading).toHaveText(title);

    const editedTitle = `${title} updated`;
    const editedBody = `New content for ${title}`;
    await heading.fill(editedTitle);
    await heading.press("Enter");
    await expect(status).toHaveAttribute("data-state", "saved");

    await expect(
      page.getByTestId(LEARNING_HANDLES.lessonSidebarLessonItem(lesson.id)),
    ).toContainText(editedTitle);
    await fillRichTextEditorFlow(page, LEARNING_HANDLES.INLINE_EDITOR, editedBody);
    await expect(status).toHaveAttribute("data-state", "dirty");
    await expect(status).toHaveAttribute("data-state", "saved");
    await page.reload();
    await expect(heading).toHaveText(editedTitle);
    await expect(page.getByTestId(RICH_TEXT_HANDLES.CONTENT)).toContainText(editedBody);
  });
});

test("two tabs can review a conflicting title and keep the latest edit", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page, context }) => {
    const title = `paired-${Date.now()}`;
    const { path, course, chapter } = await arrangeInlineLesson({ cleanup, factories, title });
    const second = await factories.createCurriculumFactory().createContentLesson(course.id, {
      chapterId: chapter.id,
      title: `Next ${title}`,
      displayOrder: 2,
    });
    const other = await context.newPage();
    await Promise.all([page.goto(path), other.goto(path)]);
    const localHeading = page.getByTestId(LEARNING_HANDLES.LESSON_TITLE);
    const remoteHeading = other.getByTestId(LEARNING_HANDLES.LESSON_TITLE);
    await Promise.all([
      expect(localHeading).toHaveAttribute("contenteditable", "plaintext-only", {
        timeout: 30_000,
      }),
      expect(remoteHeading).toHaveAttribute("contenteditable", "plaintext-only", {
        timeout: 30_000,
      }),
    ]);
    const presence = page.getByTestId(LEARNING_HANDLES.INLINE_PRESENCE);
    await expect(presence).toBeVisible();
    await localHeading.fill("Keep for review");
    await remoteHeading.fill("Other tab");
    await remoteHeading.press("Enter");
    await expect(other.getByTestId(LEARNING_HANDLES.INLINE_STATUS)).toHaveAttribute(
      "data-state",
      "saved",
    );
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_CONFLICT)).toBeVisible();
    await expect(localHeading).toContainText("Keep for review");
    await page.getByTestId(LEARNING_HANDLES.INLINE_USE_LATEST).click();
    await expect(localHeading).toHaveText("Other tab");
    await goToNextLessonFlow(other);
    await expect(remoteHeading).toHaveText(second.title);
    await expect(presence).toBeHidden();
    await other.close();
    await page.reload();
    await expect(localHeading).toHaveText("Other tab");
  });
});

test("an inline edit after learning starts goes to a draft and preserves the learner's version", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  const title = `versioned-${Date.now()}`;
  let courseId = "";
  let path = "";
  await withWorkerPage(USER_ROLE.admin, async () => {
    const arranged = await arrangeInlineLesson({ cleanup, factories, title });
    courseId = arranged.course.id;
    path = arranged.path;
  });
  await withWorkerPage(USER_ROLE.student, async ({ page: learner }) => {
    await selfEnrollCourseFlow(learner, courseId);
    await expect(learner.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveText(title);
    await expect(learner.getByTestId(LEARNING_HANDLES.INLINE_EDITOR)).toBeHidden();
    await expect(learner.getByTestId(LESSON_PROTOTYPE_HANDLES.AI_PANEL)).toHaveCount(0);
    await expect(learner.getByTestId(LEARNING_HANDLES.ADD_LESSON)).toHaveCount(0);

    await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
      await page.goto(path);
      const heading = page.getByTestId(LEARNING_HANDLES.LESSON_TITLE);
      await expect(heading).toHaveAttribute("contenteditable", "plaintext-only");
      await heading.fill("Draft title");
      await heading.press("Enter");
      await expect(page.getByTestId(LEARNING_HANDLES.INLINE_STATUS)).toHaveAttribute(
        "data-state",
        "saved",
      );
      await expect(page.getByTestId(LEARNING_HANDLES.INLINE_DRAFT)).toBeVisible();
      await page.reload();
      await expect(heading).toHaveText("Draft title");
      await page.getByTestId(LEARNING_HANDLES.ENTER_LEARNING_MODE).click();
      await expect(heading).toHaveText(title);
      await expect(page.getByTestId(LEARNING_HANDLES.INLINE_EDITOR)).toBeHidden();
      await expect(page.getByTestId(LESSON_PROTOTYPE_HANDLES.AI_PANEL)).toHaveCount(0);
      await expect(page.getByTestId(LEARNING_HANDLES.ADD_LESSON)).toHaveCount(0);
      await page.getByTestId(LEARNING_HANDLES.EXIT_LEARNING_MODE).click();
      await expect(page.getByTestId(LEARNING_HANDLES.INLINE_EDITOR)).toBeVisible();
      await expect(heading).toHaveText("Draft title");
    });

    await learner.reload();
    await expect(learner.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveText(title);
    await expect(learner.getByTestId(LEARNING_HANDLES.INLINE_EDITOR)).toBeHidden();
  });
});

test("failed changes can be restored after a reload without affecting another tab", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page, context }) => {
    const title = `recovery-${Date.now()}`;
    const { path } = await arrangeInlineLesson({ cleanup, factories, title });
    await page.goto(path);
    const heading = page.getByTestId(LEARNING_HANDLES.LESSON_TITLE);
    await expect(heading).toHaveAttribute("contenteditable", "plaintext-only");
    const reconnect = await mockInlineLessonWriteFailureFlow(page);
    const unsaved = `${title} offline`;
    await heading.fill(unsaved);
    await heading.press("Enter");
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_RETRY)).toBeVisible();

    const other = await context.newPage();
    await other.goto(path);
    await expect(other.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveAttribute(
      "contenteditable",
      "plaintext-only",
    );
    await expect(other.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveText(title);
    await expect(other.getByTestId(LEARNING_HANDLES.INLINE_RESTORE)).toBeHidden();
    await other.close();

    await reconnect();
    page.once("dialog", (dialog) => dialog.accept());
    await page.reload();
    await page.getByTestId(LEARNING_HANDLES.INLINE_RESTORE).click();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_STATUS)).toHaveAttribute(
      "data-state",
      "saved",
    );
    await page.reload();
    await expect(heading).toHaveText(unsaved);
    await expect(heading).toHaveAttribute("contenteditable", "plaintext-only");
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_RESTORE)).toBeHidden();
  });
});

test("leaving a lesson blocks invalid changes and saves a corrected title before navigation", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const title = `navigate-${Date.now()}`;
    const { path, course, chapter } = await arrangeInlineLesson({ cleanup, factories, title });
    const second = await factories.createCurriculumFactory().createContentLesson(course.id, {
      chapterId: chapter.id,
      title: `Next ${title}`,
      displayOrder: 2,
    });
    await page.goto(path);
    const heading = page.getByTestId(LEARNING_HANDLES.LESSON_TITLE);
    await expect(heading).toHaveAttribute("contenteditable", "plaintext-only");
    await heading.fill("  ");
    await goToNextLessonFlow(page);
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_DISCARD)).toBeVisible();
    await expect(heading).toHaveText("  ");
    const updated = `${title} changed`;
    await heading.fill(updated);
    await goToNextLessonFlow(page);
    await expect(heading).toHaveText(second.title);
    await page.goto(path);
    await expect(heading).toHaveText(updated);
  });
});

test("publishing an open draft protects the release and keeps an unfinished title available to copy", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const title = `publication-${Date.now()}`;
    const { course, courseFactory, path } = await arrangeInlineLesson({
      cleanup,
      factories,
      title,
    });
    await courseFactory.startDraft(course.id);
    await page.goto(path);
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_DRAFT)).toBeVisible();
    const heading = page.getByTestId(LEARNING_HANDLES.LESSON_TITLE);
    const savedTitle = `${title} ready`;
    await expect(heading).toHaveAttribute("contenteditable", "plaintext-only");
    await heading.fill(savedTitle);
    await heading.press("Enter");
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_STATUS)).toHaveAttribute(
      "data-state",
      "saved",
    );
    const unfinished = `${title} unfinished`;
    await heading.fill(unfinished);

    // Another editor publishes the saved revision while this tab is still typing.
    await courseFactory.publishDraft(course.id);
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_RELOAD)).toBeVisible();
    await expect(heading).toContainText("unfinished");
    await expect(heading).not.toHaveAttribute("contenteditable", "plaintext-only");
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_COPY)).toBeVisible();
    await page.getByTestId(LEARNING_HANDLES.INLINE_RELOAD).click();
    await expect(heading).toHaveText(savedTitle);
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_DRAFT)).toBeHidden();
  });
});

test("an author can reorder blocks without changing which paragraph an ID refers to", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const title = `blocks-${Date.now()}`;
    const { path } = await arrangeInlineLesson({ cleanup, factories, title });
    await page.goto(path);
    await expect(page.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveAttribute(
      "contenteditable",
      "plaintext-only",
    );
    const first = `First ${title}`;
    const second = `Second ${title}`;
    const paragraphs = page.getByTestId(RICH_TEXT_HANDLES.CONTENT).getByRole("paragraph");
    const status = page.getByTestId(LEARNING_HANDLES.INLINE_STATUS);
    await fillRichTextEditorFlow(page, LEARNING_HANDLES.INLINE_EDITOR, first);
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText(second);
    await expect(paragraphs).toHaveText([first, second]);
    await expect(status).toHaveAttribute("data-state", "saved");
    const blockId = await paragraphs.nth(1).getAttribute("data-authoring-block-id");
    expect(blockId).toBeTruthy();
    await paragraphs.nth(1).hover();
    await page.getByTestId(LEARNING_HANDLES.INLINE_BLOCK_MOVE_UP).click();
    await expect(paragraphs).toHaveText([second, first]);
    await expect(status).toHaveAttribute("data-state", "saved");
    await page.reload();
    await expect(paragraphs).toHaveText([second, first]);
    expect(await paragraphs.first().getAttribute("data-authoring-block-id")).toBe(blockId);
  });
});

test("an older curriculum form cannot overwrite a title saved on the lesson page", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page, context }) => {
    const title = `mixed-${Date.now()}`;
    const { course, chapter, lesson, path } = await arrangeInlineLesson({
      cleanup,
      factories,
      title,
    });
    const form = await context.newPage();
    await openCurriculumPageFlow(form, course.id);
    await openExistingLessonFlow(form, chapter.id, lesson.id);
    const pending = `${title} pending`;
    await fillContentLessonFormFlow(form, {
      title: pending,
      description: "Updated in the curriculum",
    });
    await page.goto(path);
    const heading = page.getByTestId(LEARNING_HANDLES.LESSON_TITLE);
    const saved = `${title} saved`;
    await expect(heading).toHaveAttribute("contenteditable", "plaintext-only");
    await heading.fill(saved);
    await heading.press("Enter");
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_STATUS)).toHaveAttribute(
      "data-state",
      "saved",
    );

    await form.getByTestId(CONTENT_LESSON_FORM_HANDLES.SAVE_BUTTON).click();
    await expect(form.getByTestId(TOAST_HANDLES.DESCRIPTION)).toBeVisible();
    await expect(form.getByTestId(CONTENT_LESSON_FORM_HANDLES.TITLE_INPUT)).toHaveValue(pending);
    await page.reload();
    await expect(heading).toHaveText(saved);
    await form.close();
  });
});
