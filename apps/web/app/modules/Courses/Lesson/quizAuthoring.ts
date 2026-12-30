import { LESSON_TYPES, ASSESSMENT_SCORING_MODES } from "@repo/shared";
import { match } from "ts-pattern";

import {
  defaultQuizFeedbackRanges,
  defaultQuizLessonValues,
} from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/defaults/defaultQuizLessonValues";
import { QuestionType } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";
import { normalizeQuestionAnswerFeedback } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/utils/answerFeedback";
import { toFormFeedbackRanges } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/utils/feedbackRanges";
import {
  createBlankAnswerMarker,
  getBlankAnswerIds,
  normalizeBlankAnswerLineBreaks,
  splitByBlankAnswerMarkers,
} from "~/utils/blankAnswerMarkers";

import type { TFunction } from "i18next";
import type { BetaCreateQuizLessonBody } from "~/api/generated-api";
import type {
  Question,
  QuestionOption,
} from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";
import type { QuizLessonFormValues } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/validators/quizLessonFormSchema";
import type { Lesson } from "~/modules/Admin/EditCourse/EditCourse.types";

export const isFillQuestion = (type: QuestionType) =>
  type === QuestionType.FILL_IN_THE_BLANKS_DND || type === QuestionType.FILL_IN_THE_BLANKS_TEXT;

export function makeAnswer(
  displayOrder: number,
  optionText = "",
  isCorrect = false,
): QuestionOption {
  const id = crypto.randomUUID();
  return { id, sortableId: id, displayOrder, optionText, isCorrect };
}

// Stable UUIDs keep each answer, blank and feedback attached through a reorder
// or a second save before the course overview has been reloaded.
export function makeQuestion(type: QuestionType, t: TFunction): Question {
  const id = crypto.randomUUID();
  const base = { id, sortableId: id, type, title: "", displayOrder: 1 };
  return match(type)
    .with(
      QuestionType.SINGLE_CHOICE,
      QuestionType.MULTIPLE_CHOICE,
      QuestionType.PHOTO_QUESTION_SINGLE_CHOICE,
      QuestionType.PHOTO_QUESTION_MULTIPLE_CHOICE,
      () => ({ ...base, options: [makeAnswer(1, "", true), makeAnswer(2), makeAnswer(3)] }),
    )
    .with(QuestionType.TRUE_OR_FALSE, () => ({
      ...base,
      options: [makeAnswer(1, "", true), makeAnswer(2)],
    }))
    .with(QuestionType.FILL_IN_THE_BLANKS_TEXT, QuestionType.FILL_IN_THE_BLANKS_DND, () => {
      const blank = makeAnswer(
        1,
        t("studentLessonView.editMode.newQuestion.option", { number: 1 }),
        true,
      );
      return {
        ...base,
        description: t("studentLessonView.editMode.newQuestion.blanks", {
          blank: createBlankAnswerMarker(blank.sortableId),
          interpolation: { escapeValue: false },
        }),
        options: [blank],
      };
    })
    .with(QuestionType.MATCHING, () => ({
      ...base,
      scoringMode: ASSESSMENT_SCORING_MODES.ALL_OR_NOTHING,
      options: [1, 2].map((order) => ({ ...makeAnswer(order, "", true), matchedWord: "" })),
    }))
    .with(QuestionType.SCALE_1_5, () => ({
      ...base,
      options: [1, 2, 3, 4, 5].map((scaleAnswer) => ({
        ...makeAnswer(scaleAnswer, String(scaleAnswer)),
        scaleAnswer,
      })),
    }))
    .with(QuestionType.BRIEF_RESPONSE, QuestionType.DETAILED_RESPONSE, () => ({
      ...base,
      requiresReview: false,
    }))
    .exhaustive();
}

export function toQuizForm(lesson: Lesson | null): QuizLessonFormValues {
  return {
    ...defaultQuizLessonValues,
    title: lesson?.title ?? "",
    thresholdScore: lesson?.thresholdScore ?? defaultQuizLessonValues.thresholdScore,
    attemptsLimit: lesson?.attemptsLimit ?? null,
    quizCooldownInHours: lesson?.quizCooldownInHours ?? null,
    timeLimitMinutes: lesson?.timeLimitMinutes ?? null,
    feedbackMode: lesson?.feedbackMode ?? defaultQuizLessonValues.feedbackMode,
    questionOrderMode: lesson?.questionOrderMode ?? defaultQuizLessonValues.questionOrderMode,
    answerOptionOrderMode:
      lesson?.answerOptionOrderMode ?? defaultQuizLessonValues.answerOptionOrderMode,
    feedbackRanges: toFormFeedbackRanges(
      lesson ? lesson.feedbackRanges : defaultQuizFeedbackRanges,
    ),
    questions: (lesson?.questions ?? []).map((question, index) => {
      const id = question.id ?? crypto.randomUUID();
      const options = question.options?.map((option, optionIndex) => {
        const optionId = option.id ?? crypto.randomUUID();
        return {
          id: optionId,
          sortableId: optionId,
          optionText: option.optionText ?? "",
          displayOrder: optionIndex + 1,
          isCorrect: option.isCorrect,
          matchedWord: option.matchedWord ?? undefined,
          scaleAnswer: option.scaleAnswer ?? undefined,
          feedback: option.feedback ?? undefined,
        };
      });
      let description = question.description || undefined;
      if (description && isFillQuestion(question.type)) {
        let marker = 0;
        description = normalizeBlankAnswerLineBreaks(description).replace(/\[word\]/g, () => {
          const option = options?.[marker++];
          return option ? createBlankAnswerMarker(option.id) : "";
        });
      }
      return {
        id,
        sortableId: id,
        displayOrder: index + 1,
        title: question.title ?? "",
        type: question.type,
        description,
        photoS3Key: question.photoS3Key || undefined,
        photoS3SingedUrl: question.photoS3SingedUrl || undefined,
        requiresReview: question.requiresReview,
        scoringMode: question.scoringMode,
        correctFeedback: question.correctFeedback ?? undefined,
        incorrectFeedback: question.incorrectFeedback ?? undefined,
        options,
      };
    }),
  };
}

type QuizContent = Omit<BetaCreateQuizLessonBody, "chapterId" | "writeGuard">;

export function toQuizContent(values: QuizLessonFormValues) {
  return {
    type: LESSON_TYPES.QUIZ,
    title: values.title.trim(),
    thresholdScore: values.thresholdScore ?? defaultQuizLessonValues.thresholdScore,
    attemptsLimit: values.attemptsLimit ?? null,
    quizCooldownInHours: values.attemptsLimit
      ? (values.quizCooldownInHours ?? defaultQuizLessonValues.quizCooldownInHours)
      : null,
    timeLimitMinutes: values.timeLimitMinutes ?? null,
    feedbackMode: values.feedbackMode,
    feedbackRanges: values.feedbackRanges,
    answerOptionOrderMode: values.answerOptionOrderMode,
    questionOrderMode: values.questionOrderMode,
    questions: values.questions.map(
      (
        { sortableId, options, photoS3SingedUrl: _url, thumbnailS3: _thumbnail, ...question },
        index,
      ) => {
        const blankIds = getBlankAnswerIds(question.description);
        const answers = options?.map(({ sortableId: answerId, ...option }, optionIndex) => ({
          ...option,
          id: option.id ?? answerId,
          displayOrder: optionIndex + 1,
          ...(isFillQuestion(question.type) && {
            isCorrect: blankIds.includes(option.id ?? answerId),
            matchedWord: undefined,
          }),
        }));
        return {
          ...normalizeQuestionAnswerFeedback(question),
          id: question.id ?? sortableId,
          displayOrder: index + 1,
          options: answers,
        };
      },
    ),
  } satisfies QuizContent;
}

const plainText = (html: string) =>
  new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, "\n"), "text/html").body
    .textContent ?? "";

/** The quiz as readable text, for copying edits that can no longer be saved. */
export function toQuizText({
  title,
  questions,
}: Pick<QuizLessonFormValues, "title" | "questions">) {
  const questionTexts = questions.map((question, index) => {
    const words = new Map(
      question.options?.map(({ sortableId, optionText }) => [sortableId, optionText]),
    );
    const description = splitByBlankAnswerMarkers(question.description ?? "")
      .map(
        ({ text, answerId }) =>
          plainText(text) + (answerId ? `[${words.get(answerId) ?? ""}]` : ""),
      )
      .join("");
    const answers = (question.options ?? []).map(({ optionText, matchedWord, isCorrect }) => {
      const pair = matchedWord ? ` – ${plainText(matchedWord)}` : "";
      return `${isCorrect ? "✓" : "-"} ${plainText(optionText)}${pair}`;
    });
    return [`${index + 1}. ${plainText(question.title)}`, description, ...answers]
      .filter(Boolean)
      .join("\n");
  });
  return [title, ...questionTexts].join("\n\n");
}
