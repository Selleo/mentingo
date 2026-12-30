import { QuestionType } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";

import { CURRICULUM_TEST_DATA } from "../../data/curriculum/curriculum.data";
import { LEARNING_HANDLES } from "../../data/learning/handles";
import { expect } from "../../fixtures/test.fixture";

import type { Locator, Page } from "@playwright/test";

export const questionTypes = Object.values(QuestionType);
const photoFiles: Partial<Record<QuestionType, string>> = {
  [QuestionType.PHOTO_QUESTION_SINGLE_CHOICE]: CURRICULUM_TEST_DATA.files.quizPhotoSingleChoice,
  [QuestionType.PHOTO_QUESTION_MULTIPLE_CHOICE]: CURRICULUM_TEST_DATA.files.quizPhotoMultipleChoice,
};

export async function fillQuestion(page: Page, type: QuestionType, index: number) {
  await page.getByTestId(LEARNING_HANDLES.QUIZ_ADD_QUESTION).last().click();
  const option = page.getByTestId(LEARNING_HANDLES.quizQuestionOption(type));
  await option.click();
  const card = page.getByTestId(LEARNING_HANDLES.QUIZ_QUESTION).nth(index);
  const title = card.getByTestId(LEARNING_HANDLES.QUIZ_QUESTION_TITLE);
  await title.click();
  await expect(option).toBeHidden();
  await expect(title).toBeFocused();
  await title.fill(`Question ${type}`);
  await expect(title).toHaveText(`Question ${type}`);
  const photo = photoFiles[type];
  if (photo) {
    const input = card.getByTestId(LEARNING_HANDLES.QUIZ_PHOTO);
    await input.setInputFiles(photo);
    await expect(input).toBeEnabled();
    await expect(card.getByTestId(LEARNING_HANDLES.QUIZ_PHOTO_PREVIEW)).toBeVisible();
  }
  if (type === QuestionType.SCALE_1_5) {
    await card.getByTestId(LEARNING_HANDLES.QUIZ_SCALE_LABEL).first().fill("Unlikely");
    await card.getByTestId(LEARNING_HANDLES.QUIZ_SCALE_LABEL).last().fill("Certain");
  }
  if (
    type === QuestionType.FILL_IN_THE_BLANKS_TEXT ||
    type === QuestionType.FILL_IN_THE_BLANKS_DND
  ) {
    await card.getByTestId(LEARNING_HANDLES.QUIZ_BLANK_WORD).fill("Berlin");
    await card.getByTestId(LEARNING_HANDLES.QUIZ_BLANK_ADD).click();
    await card.getByTestId(LEARNING_HANDLES.QUIZ_FEEDBACK_TOGGLE).click();
    await card.getByTestId(LEARNING_HANDLES.QUIZ_FEEDBACK_CORRECT).fill("Good match");
    await card.getByTestId(LEARNING_HANDLES.QUIZ_FEEDBACK_INCORRECT).fill("Try another city");
  }
  const answers = card.getByTestId(LEARNING_HANDLES.QUIZ_ANSWER_TEXT);
  for (const [position, answer] of (await answers.all()).entries()) {
    await answer.fill(`Answer ${position + 1}`);
    if (type === QuestionType.MATCHING) {
      await card
        .getByTestId(LEARNING_HANDLES.QUIZ_MATCH)
        .nth(position)
        .fill(`Pair ${position + 1}`);
    }
  }
  if (await answers.count()) {
    await card.getByTestId(LEARNING_HANDLES.QUIZ_ANSWER_FEEDBACK_TOGGLE).first().click();
    await card
      .getByTestId(LEARNING_HANDLES.QUIZ_ANSWER_FEEDBACK)
      .first()
      .fill(`Explanation for ${type}`);
  }
  if (type === QuestionType.MATCHING)
    await card.getByTestId(LEARNING_HANDLES.QUIZ_PARTIAL_CREDIT).click();
  if (type === QuestionType.BRIEF_RESPONSE)
    await card.getByTestId(LEARNING_HANDLES.QUIZ_REVIEW_REQUIRED).click();
}

export async function checkQuestions(cards: Locator) {
  await expect(cards).toHaveCount(questionTypes.length);
  for (const [index, type] of questionTypes.entries()) {
    const card = cards.nth(index);
    await expect(card.getByTestId(LEARNING_HANDLES.QUIZ_QUESTION_TITLE)).toHaveText(
      `Question ${type}`,
    );
    if (photoFiles[type]) {
      const photo = card.getByTestId(LEARNING_HANDLES.QUIZ_PHOTO_PREVIEW);
      await expect(photo).toBeVisible();
      await expect(photo).not.toHaveAttribute("src", /^blob:/);
      await expect
        .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
        .toBeGreaterThan(0);
    }
    if (await card.getByTestId(LEARNING_HANDLES.QUIZ_ANSWER_TEXT).count()) {
      await expect(card.getByTestId(LEARNING_HANDLES.QUIZ_ANSWER_FEEDBACK).first()).toHaveText(
        `Explanation for ${type}`,
      );
    }
    if (type === QuestionType.MATCHING) {
      await expect(card.getByTestId(LEARNING_HANDLES.QUIZ_MATCH)).toHaveText(["Pair 1", "Pair 2"]);
      await expect(card.getByTestId(LEARNING_HANDLES.QUIZ_PARTIAL_CREDIT)).toBeChecked();
    }
    if (type === QuestionType.BRIEF_RESPONSE)
      await expect(card.getByTestId(LEARNING_HANDLES.QUIZ_REVIEW_REQUIRED)).toBeChecked();
    if (type === QuestionType.SCALE_1_5) {
      const labels = card.getByTestId(LEARNING_HANDLES.QUIZ_SCALE_LABEL);
      await expect(labels.first()).toHaveText("Unlikely");
      await expect(labels.last()).toHaveText("Certain");
    }
    if (
      type === QuestionType.FILL_IN_THE_BLANKS_DND ||
      type === QuestionType.FILL_IN_THE_BLANKS_TEXT
    ) {
      const sentence = card.getByTestId(LEARNING_HANDLES.QUIZ_BLANK_SENTENCE);
      await expect(sentence).toBeVisible();
      await expect(card.getByTestId(LEARNING_HANDLES.QUIZ_FEEDBACK_CORRECT)).toHaveText(
        "Good match",
      );
      await expect(card.getByTestId(LEARNING_HANDLES.QUIZ_FEEDBACK_INCORRECT)).toHaveText(
        "Try another city",
      );
      await expect(card).toContainText("Berlin");
      if (type === QuestionType.FILL_IN_THE_BLANKS_DND)
        await expect(sentence).not.toContainText("Berlin");
      else await expect(sentence).toContainText("Berlin");
    }
  }
}
