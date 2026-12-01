import { ChevronDown, CircleCheck, CircleX, MessageSquareText } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { BaseEditor } from "~/components/RichText/Editor";
import { formatHtmlString } from "~/lib/formatters/formatHtmlString";
import { cn } from "~/lib/utils";

import { QUIZ_LESSON_FORM_HANDLES } from "../../../../../../../../e2e/data/curriculum/handles";

import type { Question } from "../QuizLessonForm.types";
import type { QuizLessonFormValues } from "../validators/quizLessonFormSchema";
import type { LucideIcon } from "lucide-react";
import type { UseFormReturn } from "react-hook-form";

type FeedbackFieldName = "correctFeedback" | "incorrectFeedback";

type FeedbackField = {
  name: FeedbackFieldName;
  labelKey: string;
  icon: LucideIcon;
  iconClassName: string;
  testId: (questionIndex: number) => string;
};

const FEEDBACK_FIELDS: FeedbackField[] = [
  {
    name: "correctFeedback",
    labelKey: "adminCourseView.curriculum.lesson.field.correctFeedback",
    icon: CircleCheck,
    iconClassName: "text-success-700",
    testId: QUIZ_LESSON_FORM_HANDLES.questionCorrectFeedbackEditor,
  },
  {
    name: "incorrectFeedback",
    labelKey: "adminCourseView.curriculum.lesson.field.incorrectFeedback",
    icon: CircleX,
    iconClassName: "text-error-700",
    testId: QUIZ_LESSON_FORM_HANDLES.questionIncorrectFeedbackEditor,
  },
];

type Props = {
  form: UseFormReturn<QuizLessonFormValues>;
  questionIndex: number;
  baseLanguageQuestion?: Question;
};

const QuestionAnswerFeedbackFields = ({ form, questionIndex, baseLanguageQuestion }: Props) => {
  const { t } = useTranslation();
  const contentId = useId();
  const hasFeedback = FEEDBACK_FIELDS.some(({ name }) =>
    formatHtmlString(form.getValues(`questions.${questionIndex}.${name}`) ?? ""),
  );
  const [isOpen, setIsOpen] = useState(hasFeedback);

  return (
    <div className="my-6 ml-16 mr-2">
      <button
        type="button"
        data-testid={QUIZ_LESSON_FORM_HANDLES.questionAnswerFeedbackToggle(questionIndex)}
        aria-expanded={isOpen}
        aria-controls={contentId}
        onClick={() => setIsOpen((currentIsOpen) => !currentIsOpen)}
        className="body-sm-md flex items-center gap-2 text-neutral-950 hover:text-primary-700"
      >
        <MessageSquareText className="size-4 text-neutral-500" aria-hidden />
        {t("adminCourseView.curriculum.lesson.field.answerFeedback")}
        <span className="body-sm text-neutral-500">
          ({t("adminCourseView.curriculum.lesson.other.optional")})
        </span>
        <ChevronDown
          className={cn("size-4 text-neutral-500 transition-transform", { "rotate-180": isOpen })}
          aria-hidden
        />
      </button>
      {isOpen && (
        <div id={contentId} className="mt-2">
          <p className="text-xs text-neutral-500">
            {t("adminCourseView.curriculum.lesson.tooltip.answerFeedback")}
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {FEEDBACK_FIELDS.map(({ name, labelKey, icon: FieldIcon, iconClassName, testId }) => (
              <div key={name} data-testid={testId(questionIndex)} className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-neutral-700">
                  <FieldIcon className={cn("size-4", iconClassName)} aria-hidden />
                  {t(labelKey)}
                </div>
                <BaseEditor
                  id={`questions-${questionIndex}-${name}`}
                  ariaLabel={t(labelKey)}
                  content={form.watch(`questions.${questionIndex}.${name}`) ?? ""}
                  placeholder={formatHtmlString(baseLanguageQuestion?.[name] ?? "")}
                  onChange={(value) =>
                    form.setValue(`questions.${questionIndex}.${name}`, value, {
                      shouldDirty: true,
                    })
                  }
                  compactToolbar
                  parentClassName="flex h-[5lh] flex-col"
                  contentClassName="min-h-0 flex-1 overflow-y-auto"
                  editorClassName="min-h-0"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default QuestionAnswerFeedbackFields;
