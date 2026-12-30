import { LESSON_TYPES } from "@repo/shared";

import { USER_ROLE } from "~/config/userRoles";

import { QUIZ_LESSON_FORM_HANDLES } from "../../data/curriculum/handles";
import { LEARNING_HANDLES } from "../../data/learning/handles";
import { expect, test } from "../../fixtures/test.fixture";
import { selfEnrollCourseFlow } from "../../flows/courses/self-enroll-course.flow";
import {
  checkQuestions,
  fillQuestion,
  questionTypes,
} from "../../flows/curriculum/fill-inline-quiz.flow";
import { createSingleChoiceQuizLessonCourse } from "../../utils/learning-courses";

import { arrangeInlineLesson } from "./curriculum-test-helpers";

test("all quiz question types, settings and answer feedback persist through a reorder", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  test.setTimeout(150_000);
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const title = `Full quiz ${Date.now()}`;
    const { path } = await arrangeInlineLesson({ cleanup, factories, title: `Start ${title}` });
    await page.goto(path);
    await page.getByTestId(LEARNING_HANDLES.addLesson(LESSON_TYPES.QUIZ)).click();
    const draft = page.getByTestId(LEARNING_HANDLES.NEW_LESSON);
    await draft.getByTestId(LEARNING_HANDLES.LESSON_TITLE).fill(title);
    await draft.getByTestId(LEARNING_HANDLES.QUIZ_OPEN_SETTINGS).click();
    const randomize = page.getByTestId(QUIZ_LESSON_FORM_HANDLES.QUESTION_ORDER_RANDOM_SWITCH);
    await randomize.click();
    await expect(randomize).toBeChecked();
    await page.getByTestId(LEARNING_HANDLES.QUIZ_CLOSE_SETTINGS).click();
    for (const [index, type] of questionTypes.entries()) await fillQuestion(page, type, index);
    await draft.getByTestId(LEARNING_HANDLES.INLINE_LESSON_SAVE).click();
    await expect(draft).toBeHidden({ timeout: 20000 });
    const editor = page.getByTestId(LEARNING_HANDLES.INLINE_EDITOR);
    await expect(editor.getByTestId(LEARNING_HANDLES.LESSON_TITLE)).toHaveText(title);
    await page.reload();
    const cards = editor.getByTestId(LEARNING_HANDLES.QUIZ_QUESTION);
    await checkQuestions(cards);
    await editor.getByTestId(LEARNING_HANDLES.QUIZ_OPEN_SETTINGS).click();
    await expect(randomize).toBeChecked();
    await page.getByTestId(LEARNING_HANDLES.QUIZ_CLOSE_SETTINGS).click();
    await cards.first().getByTestId(LEARNING_HANDLES.QUIZ_QUESTION_MOVE_DOWN).click();
    await expect(editor.getByTestId(LEARNING_HANDLES.INLINE_STATUS)).toHaveAttribute(
      "data-state",
      "saved",
    );
    await page.reload();
    await expect(cards.first().getByTestId(LEARNING_HANDLES.QUIZ_QUESTION_TITLE)).toHaveText(
      `Question ${questionTypes[1]}`,
    );
    await expect(
      cards.nth(1).getByTestId(LEARNING_HANDLES.QUIZ_ANSWER_FEEDBACK).first(),
    ).toHaveText(`Explanation for ${questionTypes[0]}`);

    // A long correctness switch must not squeeze the answer to one letter per line.
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 812 });
      const answers = cards.getByTestId(LEARNING_HANDLES.QUIZ_ANSWER_TEXT);
      await expect(answers.first()).toBeVisible();
      await expect
        .poll(() =>
          answers.evaluateAll((fields) => Math.min(...fields.map((field) => field.clientWidth))),
        )
        .toBeGreaterThanOrEqual(64);
    }
  });
});

test("editing a quiz after learning starts leaves a learner on the published answer set", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  const { courseId, lessons } = await createSingleChoiceQuizLessonCourse({
    cleanup,
    factories,
    withWorkerPage,
    prefix: `Quiz copy ${Date.now()}`,
  });
  const path = `/course/${courseId}/lesson/${lessons.quizLesson.id}`;
  await withWorkerPage(USER_ROLE.student, async ({ page: learner }) => {
    await selfEnrollCourseFlow(learner, courseId);
    await expect(learner.getByTestId(LEARNING_HANDLES.QUIZ_FORM)).toBeVisible();
    await expect(learner.getByTestId(LEARNING_HANDLES.QUIZ_ADD_QUESTION)).toHaveCount(0);
    const original = learner.getByTestId(LEARNING_HANDLES.quizOption(lessons.correctOptionId));
    await expect(original).toBeVisible();
    await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
      await page.goto(path);
      const question = page.getByTestId(LEARNING_HANDLES.QUIZ_QUESTION_TITLE);
      await question.fill("This question is in the draft");
      await question.blur();
      await expect(page.getByTestId(LEARNING_HANDLES.INLINE_STATUS)).toHaveAttribute(
        "data-state",
        "saved",
      );
      await expect(page.getByTestId(LEARNING_HANDLES.INLINE_DRAFT)).toBeVisible();
      const answer = page.getByTestId(LEARNING_HANDLES.QUIZ_ANSWER_TEXT).first();
      await answer.fill("Answer for the next release");
      await answer.blur();
      await expect(page.getByTestId(LEARNING_HANDLES.INLINE_STATUS)).toHaveAttribute(
        "data-state",
        "saved",
      );
      await page.reload();
      await expect(question).toHaveText("This question is in the draft");
      await expect(answer).toHaveText("Answer for the next release");
    });
    await learner.reload();
    await expect(original).toBeVisible();
    await expect(learner.getByTestId(LEARNING_HANDLES.QUIZ_FORM)).not.toContainText(
      "Answer for the next release",
    );
    await expect(learner.getByTestId(LEARNING_HANDLES.QUIZ_FORM)).not.toContainText(
      "This question is in the draft",
    );
  });
});

test("two quiz editors can resolve a conflicting title without replacing the saved answer key", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  const { courseId, lessons } = await createSingleChoiceQuizLessonCourse({
    cleanup,
    factories,
    withWorkerPage,
    prefix: `Quiz conflict ${Date.now()}`,
  });
  const url = `/course/${courseId}/lesson/${lessons.quizLesson.id}`;
  await withWorkerPage(USER_ROLE.admin, async ({ page, context }) => {
    const other = await context.newPage();
    await Promise.all([page.goto(url), other.goto(url)]);
    const here = page.getByTestId(LEARNING_HANDLES.LESSON_TITLE);
    const there = other.getByTestId(LEARNING_HANDLES.LESSON_TITLE);
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_PRESENCE)).toBeVisible({
      timeout: 30000,
    });
    const answer = other.getByTestId(LEARNING_HANDLES.QUIZ_ANSWER_TEXT).first();
    await answer.fill("Answer from the other tab");
    await answer.blur();
    await expect(page.getByTestId(LEARNING_HANDLES.QUIZ_ANSWER_TEXT).first()).toHaveText(
      "Answer from the other tab",
    );
    await here.fill("My title");
    await there.fill("Other title");
    await there.press("Enter");
    await expect(page.getByTestId(LEARNING_HANDLES.INLINE_CONFLICT)).toBeVisible();
    await expect(here).toContainText("My title");
    await page.getByTestId(LEARNING_HANDLES.INLINE_KEEP_MINE).click();
    await expect(there).toHaveText("My title");
    await other.close();
    await page.reload();
    await expect(here).toHaveText("My title");
    await expect(page.getByTestId(LEARNING_HANDLES.QUIZ_ANSWER_TEXT).first()).toHaveText(
      "Answer from the other tab",
    );
  });
});
