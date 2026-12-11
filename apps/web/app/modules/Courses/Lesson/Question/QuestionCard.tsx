import { sanitizeQuizQuestionTitle } from "@repo/shared";
import { useId } from "react";
import { useTranslation } from "react-i18next";

import { ProgressBadge } from "~/components/Badges/ProgressBadge";

import { LEARNING_HANDLES } from "../../../../../e2e/data/learning/handles";
import { LESSON_KICKER_CLASS_NAME } from "../lessonKicker";

import { QuestionAnswerFeedback } from "./QuestionAnswerFeedback";

import type { QuizQuestion } from "./types";
import type { ReactNode } from "react";

type QuestionCardProps = {
  questionNumber: number | undefined;
  title: string | undefined;
  questionType:
    | "singleChoice"
    | "multipleChoice"
    | "trueOrFalseQuestion"
    | "oneOrTwoWordSentence"
    | "threeOrFiveWordSentence"
    | "scale_1_5"
    | "matching";
  isAwaitingReview?: boolean;
  reviewerFeedback?: QuizQuestion["reviewerFeedback"];
  questionId?: string;
  answerFeedback?: QuizQuestion["answerFeedback"];
  /** Lets a single answer control inside the card be labelled by the question title. */
  titleId?: string;
  children: ReactNode;
};

export const QuestionCard = ({
  children,
  questionNumber,
  questionType,
  isAwaitingReview = false,
  reviewerFeedback,
  questionId,
  answerFeedback,
  title,
  titleId: providedTitleId,
}: QuestionCardProps) => {
  const { t } = useTranslation();
  const generatedTitleId = useId();
  const titleId = providedTitleId ?? generatedTitleId;
  const instructionId = useId();

  // A fieldset labelled by the title lets screen readers announce the question with its answers.
  return (
    <fieldset
      aria-labelledby={titleId}
      aria-describedby={instructionId}
      className="flex min-w-0 flex-col gap-2 rounded-lg border border-neutral-200 bg-white p-8"
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <div className={LESSON_KICKER_CLASS_NAME}>
            {t("studentLessonView.other.question")} {questionNumber ?? 0}
          </div>
          {isAwaitingReview && (
            <span data-testid={LEARNING_HANDLES.QUESTION_AWAITING_REVIEW}>
              <ProgressBadge progress="awaitingReview" />
            </span>
          )}
        </div>
        <div
          id={titleId}
          className="h6 text-neutral-950"
          dangerouslySetInnerHTML={{
            __html: sanitizeQuizQuestionTitle(
              title ?? t("studentLessonView.other.questionTitleNotProvided"),
            ),
          }}
        />
      </div>
      <div id={instructionId} className="body-base text-neutral-900">
        {t(`studentLessonView.other.${questionType}`)}
      </div>
      <div className="mt-4 flex flex-col gap-4">{children}</div>
      {questionId && <QuestionAnswerFeedback questionId={questionId} feedback={answerFeedback} />}
      {reviewerFeedback && (
        <div className="mt-2 flex flex-col gap-1 rounded-lg bg-neutral-50 p-4">
          <span
            className="body-sm-md text-neutral-950"
            data-testid={LEARNING_HANDLES.REVIEWER_FEEDBACK_POINTS}
          >
            {t("quizGrading.points", {
              points: reviewerFeedback.awardedPoints,
              max: reviewerFeedback.maximumPoints,
            })}
          </span>
          {reviewerFeedback.comment && (
            <p
              className="body-sm whitespace-pre-wrap break-words text-neutral-900"
              data-testid={LEARNING_HANDLES.REVIEWER_FEEDBACK_COMMENT}
            >
              {reviewerFeedback.comment}
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
};
