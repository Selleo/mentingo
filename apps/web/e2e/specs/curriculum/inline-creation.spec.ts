import { LESSON_TYPES } from "@repo/shared";

import { USER_ROLE } from "~/config/userRoles";

import { RICH_TEXT_HANDLES } from "../../data/common/handles";
import { COURSE_TOC_HANDLES } from "../../data/courses/handles";
import {
  AI_MENTOR_LESSON_FORM_HANDLES,
  EMBED_LESSON_FORM_HANDLES,
  SCORM_LESSON_FORM_HANDLES,
} from "../../data/curriculum/handles";
import { LEARNING_HANDLES } from "../../data/learning/handles";
import { LIVE_TRAINING_FORM_HANDLES } from "../../data/live-training/handles";
import { SCORM_TEST_DATA } from "../../data/scorm/scorm.data";
import { expect, test } from "../../fixtures/test.fixture";
import { fillRichTextEditorFlow } from "../../flows/courses/editor.flow";
import { fillAiMentorLessonFormFlow } from "../../flows/curriculum/fill-ai-mentor-lesson-form.flow";
import { mockLumaConfigFlow } from "../../flows/curriculum/mock-luma-config.flow";
import { openCourseOverviewFlow } from "../../flows/learning/open-course-overview.flow";

import { arrangeCurriculumChapter, arrangeInlineLesson } from "./curriculum-test-helpers";

test("the lesson outline offers every lesson type and creates a real content lesson", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const { path } = await arrangeInlineLesson({
      cleanup,
      factories,
      title: `Outline ${Date.now()}`,
    });
    await page.goto(path);
    for (const type of Object.values(LESSON_TYPES)) {
      await expect(page.getByTestId(LEARNING_HANDLES.addLesson(type))).toBeVisible();
    }
    await page.getByTestId(LEARNING_HANDLES.addLesson(LESSON_TYPES.CONTENT)).click();
    const draft = page.getByTestId(LEARNING_HANDLES.NEW_LESSON);
    const title = "A new page";
    await draft.getByTestId(LEARNING_HANDLES.LESSON_TITLE).fill(title);
    await fillRichTextEditorFlow(page, LEARNING_HANDLES.NEW_LESSON, "New lesson material");
    await draft.getByTestId(LEARNING_HANDLES.INLINE_LESSON_SAVE).click();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_EDITOR)).toBeVisible();
    await page.reload();
    await expect(page.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveText(title);
    await expect(page.getByTestId(RICH_TEXT_HANDLES.CONTENT)).toContainText("New lesson material");
  });
});

test("an embed resource can be added and edited without opening the admin course editor", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const { path } = await arrangeInlineLesson({
      cleanup,
      factories,
      title: `Embed ${Date.now()}`,
    });
    await page.goto(path);
    await page.getByTestId(LEARNING_HANDLES.addLesson(LESSON_TYPES.EMBED)).click();
    const title = "Embedded reading";
    const field = page.getByTestId(EMBED_LESSON_FORM_HANDLES.resourceUrlInput(0));
    const edit = page.getByTestId(LEARNING_HANDLES.INLINE_LESSON_EDIT);
    const save = page.getByTestId(LEARNING_HANDLES.INLINE_LESSON_SAVE);
    await page
      .getByTestId(LEARNING_HANDLES.NEW_LESSON)
      .getByTestId(LEARNING_HANDLES.LESSON_TITLE)
      .fill(title);
    await field.fill("https://example.com/reading");
    await save.click();
    await edit.click();
    await expect(field).toHaveValue("https://example.com/reading");
    await field.fill("https://example.com/updated");
    await save.click();
    await expect(edit).toBeVisible();
    await page.reload();
    await edit.click();
    await expect(field).toHaveValue("https://example.com/updated");
  });
});

test("an author can upload a SCORM package and reopen the saved lesson", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const { path } = await arrangeInlineLesson({
      cleanup,
      factories,
      title: `SCORM ${Date.now()}`,
    });
    await page.goto(path);
    await page.getByTestId(LEARNING_HANDLES.addLesson(LESSON_TYPES.SCORM)).click();
    await page
      .getByTestId(LEARNING_HANDLES.NEW_LESSON)
      .getByTestId(LEARNING_HANDLES.LESSON_TITLE)
      .fill("Packaging lesson");
    await page
      .getByTestId(SCORM_LESSON_FORM_HANDLES.PACKAGE_INPUT)
      .setInputFiles(SCORM_TEST_DATA.files.singleScoPackage);
    await expect(page.getByTestId(SCORM_LESSON_FORM_HANDLES.PACKAGE_SELECTED_FILE)).toBeVisible();
    await page.getByTestId(LEARNING_HANDLES.INLINE_LESSON_SAVE).click();
    const edit = page.getByTestId(LEARNING_HANDLES.INLINE_LESSON_EDIT);
    await edit.click({ timeout: 30000 });
    await expect(page.getByTestId(SCORM_LESSON_FORM_HANDLES.PACKAGE_READONLY)).toBeVisible();
    await page
      .getByTestId(LEARNING_HANDLES.INLINE_EDITOR)
      .getByTestId(LEARNING_HANDLES.LESSON_TITLE)
      .fill("Revised package title");
    await page.getByTestId(LEARNING_HANDLES.INLINE_LESSON_SAVE).click();
    await expect(edit).toBeVisible();
    await page.reload();
    await expect(page.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveText(
      "Revised package title",
    );
  });
});

test("an author can create an AI Mentor lesson and edit the saved scenario", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const { path } = await arrangeInlineLesson({
      cleanup,
      factories,
      title: `Mentor ${Date.now()}`,
    });
    await mockLumaConfigFlow(page, {
      enabled: true,
      courseGenerationEnabled: false,
      voiceMentorEnabled: true,
    });
    await page.goto(path);
    await page.getByTestId(LEARNING_HANDLES.addLesson(LESSON_TYPES.AI_MENTOR)).click();
    await expect(page.getByTestId(LEARNING_HANDLES.NEW_LESSON)).toBeVisible();
    const scenario = "Practice a concise discovery conversation.";
    await fillAiMentorLessonFormFlow(page, {
      title: "Discovery calls",
      titleHandle: LEARNING_HANDLES.LESSON_TITLE,
      name: "Customer",
      description: "Practice with a mentor.",
      scenario,
    });
    const save = page.getByTestId(LEARNING_HANDLES.INLINE_LESSON_SAVE);
    await save.click();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_EDITOR)).toBeVisible();
    const url = page.url();
    await page.getByTestId(AI_MENTOR_LESSON_FORM_HANDLES.MENTOR_CONFIGURATION_BUTTON).click();
    const scenarioEditor = page.getByTestId(AI_MENTOR_LESSON_FORM_HANDLES.MENTOR_SCENARIO_INPUT);
    await expect(scenarioEditor).toContainText(scenario);
    const revised = "Practice handling a new customer question.";
    await fillRichTextEditorFlow(
      page,
      AI_MENTOR_LESSON_FORM_HANDLES.MENTOR_SCENARIO_INPUT,
      revised,
    );
    await page.getByTestId(AI_MENTOR_LESSON_FORM_HANDLES.MENTOR_CONFIGURATION_APPLY_BUTTON).click();
    await save.click();
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_EDITOR)).toBeHidden();
    await page.goto(url);
    await page.getByTestId(AI_MENTOR_LESSON_FORM_HANDLES.MENTOR_CONFIGURATION_BUTTON).click();
    await expect(scenarioEditor).toContainText(revised);
  });
});

test("an author can schedule a live training from the lesson outline and rename its lesson", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const title = `Workshop ${Date.now()}`;
    const training = factories.createLiveTrainingFactory();
    cleanup.add(await training.ensureLiveTrainingEnabled());
    cleanup.add(async () => {
      const session = await training.findByTitle(title);
      if (session) await training.delete(session.id);
    });
    const { path } = await arrangeInlineLesson({
      cleanup,
      factories,
      title: `Session ${Date.now()}`,
    });
    await page.goto(path);
    await page.getByTestId(LEARNING_HANDLES.addLesson(LESSON_TYPES.LIVE_TRAINING)).click();
    const prefix = "draft-lesson-live-training";
    await page
      .getByTestId(LEARNING_HANDLES.NEW_LESSON)
      .getByTestId(LEARNING_HANDLES.LESSON_TITLE)
      .fill("Group exercises");
    await page.getByTestId(LIVE_TRAINING_FORM_HANDLES.titleInput(prefix)).fill(title);
    await page.getByTestId(LIVE_TRAINING_FORM_HANDLES.locationInput(prefix)).fill("Workshop room");
    const save = page.getByTestId(LEARNING_HANDLES.INLINE_LESSON_SAVE);
    const edit = page.getByTestId(LEARNING_HANDLES.INLINE_LESSON_EDIT);
    await save.click();
    await edit.click();
    await page
      .getByTestId(LEARNING_HANDLES.INLINE_EDITOR)
      .getByTestId(LEARNING_HANDLES.LESSON_TITLE)
      .fill("Group exercises revised");
    await save.click();
    await expect(edit).toBeVisible();
    await page.reload();
    await expect(page.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveText(
      "Group exercises revised",
    );
  });
});

test("an empty chapter can receive its first lesson from the course page", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  const title = `First lesson ${Date.now()}`;
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const { course, chapter } = await arrangeCurriculumChapter({ cleanup, factories, title });
    await openCourseOverviewFlow(page, course.id);
    await page.getByTestId(COURSE_TOC_HANDLES.chapter(chapter.id)).click();
    for (const type of Object.values(LESSON_TYPES)) {
      await expect(page.getByTestId(LEARNING_HANDLES.addLesson(type))).toBeVisible();
    }
    await page.getByTestId(LEARNING_HANDLES.addLesson(LESSON_TYPES.CONTENT)).click();
    const draft = page.getByTestId(LEARNING_HANDLES.NEW_LESSON);
    await draft.getByTestId(LEARNING_HANDLES.LESSON_TITLE).fill(title);
    await fillRichTextEditorFlow(page, LEARNING_HANDLES.NEW_LESSON, "First material");
    await draft.getByTestId(LEARNING_HANDLES.INLINE_LESSON_SAVE).click();
    const editor = page.getByTestId(LEARNING_HANDLES.INLINE_EDITOR);
    await expect(editor.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveText(title);
    await page.reload();
    await expect(editor.getByTestId(RICH_TEXT_HANDLES.CONTENT)).toContainText("First material");
  });
});
