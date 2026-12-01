import { QUIZ_ANSWER_FEEDBACK_MAX_LENGTH } from "@repo/shared";
import { CornerDownRight } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { Input } from "~/components/ui/input";

import { QUIZ_LESSON_FORM_HANDLES } from "../../../../../../../../e2e/data/curriculum/handles";

import type { QuestionOption } from "../QuizLessonForm.types";
import type { QuizLessonFormValues } from "../validators/quizLessonFormSchema";
import type { UseFormReturn } from "react-hook-form";

type Props = {
  form: UseFormReturn<QuizLessonFormValues>;
  questionIndex: number;
  optionIndex: number;
  option: QuestionOption;
  baseLanguageOption?: QuestionOption;
};

const OptionFeedbackInput = ({
  form,
  questionIndex,
  optionIndex,
  option,
  baseLanguageOption,
}: Props) => {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!option.feedback) inputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- focus once, when the field opens
  }, []);

  const feedbackError =
    form.formState.errors.questions?.[questionIndex]?.options?.[optionIndex]?.feedback?.message;

  return (
    <div className="mt-2 pl-12">
      <div className="flex items-center gap-2">
        <CornerDownRight className="size-4 shrink-0 text-neutral-400" aria-hidden />
        <Input
          data-testid={QUIZ_LESSON_FORM_HANDLES.optionFeedbackInput(questionIndex, optionIndex)}
          type="text"
          ref={inputRef}
          name={`questions.${questionIndex}.options.${optionIndex}.feedback`}
          aria-label={t("adminCourseView.curriculum.lesson.other.optionFeedback")}
          value={option.feedback ?? ""}
          maxLength={QUIZ_ANSWER_FEEDBACK_MAX_LENGTH.OPTION}
          onChange={(event) =>
            form.setValue(
              `questions.${questionIndex}.options.${optionIndex}.feedback`,
              event.target.value,
              { shouldDirty: true },
            )
          }
          placeholder={
            baseLanguageOption?.feedback ||
            t("adminCourseView.curriculum.lesson.placeholder.optionFeedback")
          }
          className="h-8 border-neutral-200 bg-neutral-50 text-sm"
        />
      </div>
      {feedbackError && <p className="ml-6 mt-1 text-sm text-red-500">{feedbackError}</p>}
    </div>
  );
};

export default OptionFeedbackInput;
