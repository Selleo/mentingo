import { MessageSquareText } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { InlineEditableText, type QuestionEditor } from "~/modules/Courses/Lesson/QuizEditMode";

import { LEARNING_HANDLES } from "../../../../../e2e/data/learning/handles";

// Quiz edit mode: optional feedback for the whole question, for types whose answers have none of
// their own. Hidden behind a button until wanted.
export function QuestionFeedbackField({ editing }: { editing: QuestionEditor }) {
  const { t } = useTranslation();
  const { question, update } = editing;
  const [isOpen, setIsOpen] = useState(
    Boolean(question.correctFeedback || question.incorrectFeedback),
  );

  if (!isOpen) {
    return (
      // Laid out like "Add answer": the icon in the grip column, then the label.
      <button
        type="button"
        data-testid={LEARNING_HANDLES.QUIZ_FEEDBACK_TOGGLE}
        onClick={() => setIsOpen(true)}
        className="group/add flex w-fit items-center gap-mds-4 rounded-mds-field-sm text-mds-button-sm font-semibold text-mds-text transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-mds-field-sm transition-colors group-hover/add:bg-mds-bg-subtle">
          <MessageSquareText aria-hidden="true" className="size-3.5" />
        </span>
        {t("studentLessonView.editMode.questionFeedback.add")}
        <span className="font-normal text-mds-text-muted">
          {t("studentLessonView.editMode.questionFeedback.optional")}
        </span>
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-mds-8">
      {(["correctFeedback", "incorrectFeedback"] as const).map((field) => (
        <label key={field} className="flex flex-col gap-mds-4">
          <span className="text-mds-button-sm font-semibold text-mds-text-muted">
            {t(`adminCourseView.curriculum.lesson.field.${field}`)}
          </span>
          <InlineEditableText
            text={question[field] ?? ""}
            asHtml
            testId={
              field === "correctFeedback"
                ? LEARNING_HANDLES.QUIZ_FEEDBACK_CORRECT
                : LEARNING_HANDLES.QUIZ_FEEDBACK_INCORRECT
            }
            onChange={(value) => update({ [field]: value })}
            placeholder={t("studentLessonView.editMode.questionFeedback.placeholder")}
            className="block w-full text-mds-body-sm text-mds-text-secondary"
          />
        </label>
      ))}
    </div>
  );
}
