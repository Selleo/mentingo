import { omit } from "lodash-es";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";

import { equalQuizFields, type QuizDocument } from "~/api/mutations/useSaveInlineQuiz";
import { cn } from "~/lib/utils";
import {
  BLOCK_DIFF_STATUS,
  WORD_DIFF_TYPE,
} from "~/modules/CourseAuthoring/review/curriculumReview.constants";
import {
  ADDED_WORDS_CLASS_NAME,
  DiffText,
  REMOVED_WORDS_CLASS_NAME,
} from "~/modules/CourseAuthoring/review/DiffText";
import { currentQuestion, diffQuestions } from "~/modules/CourseAuthoring/review/quizDiff";
import { answerRows } from "~/modules/CourseAuthoring/review/QuizDiffView";

import { LESSON_KICKER_CLASS_NAME } from "./lessonKicker";
import { isFillQuestion } from "./quizAuthoring";

import type { QuestionDiffEntry } from "~/modules/CourseAuthoring/review/quizDiff";

type QuizBody = QuizDocument["body"];

const reviewQuestion = (question: QuizBody["questions"][number], index: number) => {
  const review = currentQuestion(question, index);
  return {
    ...review,
    // Only fill-in-the-blanks questions show their description, as the sentence to complete.
    prompt: isFillQuestion(question.type) ? review.prompt : "",
    answers: (question.options ?? []).map(({ sortableId, optionText, matchedWord, isCorrect }) => ({
      key: sortableId,
      text: [optionText, matchedWord].filter(Boolean).join(" → "),
      correct: isCorrect,
    })),
  };
};

export const diffQuizQuestions = (saved: QuizBody, mine: QuizBody) =>
  diffQuestions(saved.questions.map(reviewQuestion), mine.questions.map(reviewQuestion));

// Everything the marked questions and settings already show.
const unmarkedFields = ({ questions, ...settings }: QuizBody) => ({
  ...omit(settings, ["thresholdScore", "timeLimitMinutes", "attemptsLimit"]),
  questions: questions.map(({ options, ...question }) => ({
    ...omit(question, ["title", "description"]),
    options: options?.map((option) => omit(option, ["optionText", "matchedWord", "isCorrect"])),
  })),
});

const SUMMARY_KEY = "studentLessonView.editMode.quizSettings";

/** Changed quiz settings, shown under the settings they belong to. */
export function QuizSettingsDiff({ saved, mine }: { saved: QuizBody; mine: QuizBody }) {
  const { t } = useTranslation();
  const settingsOf = ({ thresholdScore, timeLimitMinutes, attemptsLimit }: QuizBody) => [
    {
      label: t(`${SUMMARY_KEY}.thresholdLabel`),
      value: t(`${SUMMARY_KEY}.threshold`, { value: thresholdScore }),
    },
    {
      label: t(`${SUMMARY_KEY}.timeLabel`),
      value: timeLimitMinutes
        ? t(`${SUMMARY_KEY}.timeLimit`, { minutes: timeLimitMinutes })
        : t(`${SUMMARY_KEY}.noLimit`),
    },
    {
      label: t(`${SUMMARY_KEY}.attemptsLabel`),
      value: attemptsLimit ? String(attemptsLimit) : t(`${SUMMARY_KEY}.noLimit`),
    },
  ];
  const mySettings = settingsOf(mine);
  const changes = settingsOf(saved).flatMap(({ label, value }, index) =>
    value === mySettings[index].value
      ? []
      : [{ label, before: value, after: mySettings[index].value }],
  );
  const hasUnmarkedChanges = !equalQuizFields(unmarkedFields(saved), unmarkedFields(mine));

  if (!changes.length && !hasUnmarkedChanges) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-mds-16 gap-y-mds-4 px-mds-16 text-mds-body-sm text-mds-text-secondary">
      {changes.map(({ label, before, after }) => (
        <span key={label}>
          {label} <del className={REMOVED_WORDS_CLASS_NAME}>{before}</del>{" "}
          <ins className={cn(ADDED_WORDS_CLASS_NAME, "no-underline")}>{after}</ins>
        </span>
      ))}
      {hasUnmarkedChanges && <span>{t("studentLessonView.inline.otherDifferences")}</span>}
    </div>
  );
}

/** A quiz question with the author's changes marked in it. */
export function QuizQuestionDiff({ entry, number }: { entry: QuestionDiffEntry; number: number }) {
  const { t } = useTranslation();
  const isAdded = entry.status === BLOCK_DIFF_STATUS.ADDED;
  const isRemoved = entry.status === BLOCK_DIFF_STATUS.REMOVED;
  const question = isRemoved ? entry.before : entry.after;
  const before = isAdded ? question : entry.before;

  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-mds-card border border-mds-border bg-mds-bg-surface px-8 py-6",
        isAdded && "border-success-300 bg-success-50",
        isRemoved && "border-error-300 bg-error-50",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className={LESSON_KICKER_CLASS_NAME}>
          {t("studentLessonView.other.question")} {number}
        </p>
        <span className="text-xs font-semibold text-mds-text-secondary">
          {t(`courseAuthoring.reviewMode.blockStatus.${entry.status}`)}
        </span>
      </div>
      <p className={cn("h6 leading-snug text-neutral-950", isRemoved && "line-through")}>
        <DiffText before={before.title} after={question.title} />
      </p>
      {(before.prompt || question.prompt) && (
        <p className="body-base text-neutral-900">
          <DiffText before={before.prompt} after={question.prompt} />
        </p>
      )}
      <ul className="mt-4 flex flex-col gap-mds-8">
        {answerRows(before.answers, question.answers).map(({ answer, status, before: saved }) => (
          <li
            key={`${status}-${answer.key}`}
            className={cn(
              "flex items-center gap-mds-12 rounded-mds-field border border-mds-border bg-mds-bg-surface px-mds-16 py-mds-12",
              status === WORD_DIFF_TYPE.ADDED && "border-success-300 bg-success-50",
              status === WORD_DIFF_TYPE.REMOVED &&
                "border-error-300 bg-error-50 text-error-700 line-through",
            )}
          >
            <span className="min-w-0 flex-1 break-words">
              <DiffText before={saved?.text ?? answer.text} after={answer.text} />
            </span>
            <CorrectnessMark
              before={saved ? Boolean(saved.correct) : Boolean(answer.correct)}
              after={Boolean(answer.correct)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CorrectnessMark({ before, after }: { before: boolean; after: boolean }) {
  const { t } = useTranslation();
  if (!before && !after) return null;

  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-mds-4 px-mds-4 text-mds-body-sm text-mds-text-secondary",
        !before && ADDED_WORDS_CLASS_NAME,
        !after && REMOVED_WORDS_CLASS_NAME,
      )}
    >
      <Check aria-hidden className="size-4" />
      {t("studentLessonView.editMode.answerEditor.correct")}
    </span>
  );
}
