import { MessageSquareText } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { InlineEditableText } from "~/modules/Courses/Lesson/QuizEditMode";

// Quiz edit mode: optional feedback for the whole question, for types whose answers have none of
// their own. Hidden behind a button until wanted.
export function QuestionFeedbackField() {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  if (!isOpen) {
    return (
      // Laid out like "Add answer": the icon in the grip column, then the label.
      <button
        type="button"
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
    <label className="flex flex-col gap-mds-4">
      <span className="text-mds-button-sm font-semibold text-mds-text-muted">
        {t("studentLessonView.editMode.answerEditor.feedback")}
      </span>
      <InlineEditableText
        text=""
        placeholder={t("studentLessonView.editMode.questionFeedback.placeholder")}
        className="block w-full text-mds-body-sm text-mds-text-secondary"
      />
    </label>
  );
}
