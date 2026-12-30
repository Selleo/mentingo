import { useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { Icon } from "~/components/Icon";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { cn } from "~/lib/utils";
import { useQuizContext } from "~/modules/Courses/components/QuizContextProvider";
import { QUIZ_ANSWER_FOCUS_RING, SELECT_OPTION_VARIANTS } from "~/modules/Courses/Lesson/constants";
import { InlineEditableText } from "~/modules/Courses/Lesson/QuizEditMode";

import { LEARNING_HANDLES } from "../../../../../../e2e/data/learning/handles";

import type { QuizForm } from "~/modules/Courses/Lesson/types";

type MultiSelectProps = {
  answer: string | null;
  answerId: string;
  isCorrectAnswer?: boolean | null;
  isCorrectAnswerNotSelected?: boolean | null;
  isFieldDisabled: boolean;
  isCompleted: boolean;
  isStudentAnswer: boolean;
  isWrongAnswer: boolean;
  questionId: string;
  optionFieldId?: "multiAnswerQuestions" | "photoQuestionMultipleChoice";
  isPreviewMode: boolean;
};

export const MultiSelect = ({
  questionId,
  isFieldDisabled,
  answerId,
  isCorrectAnswer,
  isWrongAnswer,
  isStudentAnswer,
  isCorrectAnswerNotSelected,
  isCompleted,
  answer,
  optionFieldId = "multiAnswerQuestions",
  isPreviewMode,
}: MultiSelectProps) => {
  const { register, setValue, getValues } = useFormContext<QuizForm>();
  const { t } = useTranslation();
  const { isQuizFeedbackRedacted, isQuizSubmitted } = useQuizContext();
  const getAnswerClasses = () => {
    if (isQuizFeedbackRedacted && isStudentAnswer) {
      return SELECT_OPTION_VARIANTS.redactedAnswerSelected;
    }

    if (isCorrectAnswer === null) return SELECT_OPTION_VARIANTS.default;

    if (isCorrectAnswerNotSelected) {
      return SELECT_OPTION_VARIANTS.correctAnswerUnselected;
    }

    if (isCorrectAnswer) {
      return SELECT_OPTION_VARIANTS.correctAnswerSelected;
    }

    if (isWrongAnswer) {
      return SELECT_OPTION_VARIANTS.incorrectAnswerSelected;
    }

    return SELECT_OPTION_VARIANTS.default;
  };

  const classes = getAnswerClasses();

  const isInputToggleHidden =
    isCompleted &&
    isStudentAnswer &&
    (isCorrectAnswerNotSelected || isWrongAnswer || isCorrectAnswer);

  return (
    <label
      htmlFor={answerId}
      className={cn(
        "flex items-center space-x-3 rounded-lg border border-primary-200 px-4 py-3 cursor-pointer *:cursor-pointer",
        QUIZ_ANSWER_FOCUS_RING,
        { "pointer-events-none cursor-not-allowed": isFieldDisabled },
        classes,
      )}
    >
      <Input
        className={cn("size-4", {
          "not-sr-only": !isCompleted,
          "sr-only": isInputToggleHidden,
        })}
        id={answerId}
        data-testid={LEARNING_HANDLES.quizOption(answerId)}
        readOnly
        // pointer-events-none only stops the mouse; disabled also stops arrow keys and Space.
        disabled={isFieldDisabled}
        type="checkbox"
        value={answerId}
        {...register(`${optionFieldId}.${questionId}.${answerId}`)}
        onChange={(event) => {
          const clickedOption = event.target.value;
          const currentValues =
            optionFieldId === "multiAnswerQuestions"
              ? getValues().multiAnswerQuestions[questionId]
              : getValues().photoQuestionMultipleChoice[questionId];

          const updatedValues = Object.keys(currentValues).reduce<Record<string, string | null>>(
            (acc, key) => {
              if (key === clickedOption) {
                acc[key] = currentValues[key] ? null : key;
              } else {
                acc[key] = currentValues[key];
              }
              return acc;
            },
            {},
          );

          setValue(`${optionFieldId}.${questionId}`, updatedValues);
        }}
        onBlur={undefined}
      />
      <Icon
        name={
          (isQuizFeedbackRedacted && isStudentAnswer) ||
          isCorrectAnswer ||
          isCorrectAnswerNotSelected
            ? "InputRoundedMarkerSuccess"
            : "InputRoundedMarkerError"
        }
        className={cn("!ml-0", {
          grayscale: isQuizFeedbackRedacted && isQuizSubmitted,
          "sr-only":
            !isCompleted ||
            isCorrectAnswerNotSelected ||
            (!isCorrectAnswerNotSelected && !isStudentAnswer),
        })}
      />
      <Label
        className="body-base flex w-full justify-between text-start font-normal text-neutral-950"
        htmlFor={answerId}
        onClick={(e) => e.stopPropagation()}
      >
        <InlineEditableText text={answer} />
        <span className={classes}>
          {isStudentAnswer &&
            isCompleted &&
            (isPreviewMode
              ? t("studentCourseView.lesson.studentsAnswer")
              : t("studentCourseView.lesson.yourAnswer"))}
          {isCorrectAnswerNotSelected && t("studentCourseView.lesson.missingAnswer")}
        </span>
      </Label>
    </label>
  );
};
