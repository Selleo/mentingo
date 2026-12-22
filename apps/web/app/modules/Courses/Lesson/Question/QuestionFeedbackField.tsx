import { MessageSquareText } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { InlineEditableText } from "~/modules/Courses/Lesson/QuizEditMode";

// Quiz edit mode: optional feedback for the whole question, for types whose answers have none of
// their own. Hidden behind a button until wanted.
export function QuestionFeedbackField() {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  if (!isOpen) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setIsOpen(true)}
        className="w-fit gap-mds-8"
      >
        <MessageSquareText aria-hidden="true" className="size-4" />
        {t("studentLessonView.editMode.questionFeedback.add")}
      </Button>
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
