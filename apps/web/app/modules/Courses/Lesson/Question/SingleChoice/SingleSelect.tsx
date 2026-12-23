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

type SelectAnswerOptionQuizProps = {
  answer: string | null;
  answerId: string;
  isCorrectAnswer?: boolean | null;
  isCorrectAnswerNotSelected?: boolean | null;
  isFieldDisabled: boolean;
  isCompleted: boolean;
  isStudentAnswer: boolean;
  isWrongAnswer: boolean;
  questionId: string;
  optionFieldId?: "singleAnswerQuestions" | "photoQuestionSingleChoice";
  isPreviewMode: boolean;
};

export const SingleSelect = ({
  answer,
  answerId,
  isCorrectAnswer,
  isCorrectAnswerNotSelected,
  isFieldDisabled,
  isCompleted,
  isStudentAnswer,
  isWrongAnswer,
  questionId,
  optionFieldId = "singleAnswerQuestions",
  isPreviewMode,
}: SelectAnswerOptionQuizProps) => {
  const { register, setValue, getValues } = useFormContext<QuizForm>();
  const { t } = useTranslation();
  const { isQuizFeedbackRedacted, isQuizSubmitted } = useQuizContext();
  const getAnswerClasses = () => {
    if (isQuizFeedbackRedacted && isStudentAnswer && isQuizSubmitted) {
      return SELECT_OPTION_VARIANTS.redactedAnswerSelected;
    }

    if (isCorrectAnswer === null) return SELECT_OPTION_VARIANTS.default;

    if (isCorrectAnswer || isCorrectAnswerNotSelected) {
      return SELECT_OPTION_VARIANTS.correctAnswerSelected;
    }

    if (isWrongAnswer) {
      return SELECT_OPTION_VARIANTS.incorrectAnswerSelected;
    }

    return SELECT_OPTION_VARIANTS.default;
  };

  const classes = getAnswerClasses();

  const isInputToggleHidden =
    (isCompleted && !isStudentAnswer && isCorrectAnswerNotSelected) ||
    (isCompleted &&
      isStudentAnswer &&
      (isCorrectAnswerNotSelected || isWrongAnswer || isCorrectAnswer));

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
        type="radio"
        value={answerId}
        {...register(`${optionFieldId}.${questionId}.${answerId}`)}
        // One DOM name per question groups its radios natively; the form path above stays per option.
        name={`${optionFieldId}.${questionId}`}
        onChange={(event) => {
          const { singleAnswerQuestions, photoQuestionSingleChoice } = getValues();

          const answersByFieldId =
            optionFieldId === "singleAnswerQuestions"
              ? singleAnswerQuestions
              : photoQuestionSingleChoice;

          const updatedAnswers = Object.keys(answersByFieldId[questionId]).reduce<
            Record<string, string | null>
          >((acc, key) => {
            if (key === answerId) {
              acc[key] = event.target.value;

              return acc;
            }

            acc[key] = null;

            return acc;
          }, {});

          setValue(`${optionFieldId}.${questionId}`, updatedAnswers);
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
          "sr-only": !isCompleted || (!isCorrectAnswerNotSelected && !isStudentAnswer),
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
        </span>
      </Label>
    </label>
  );
};
