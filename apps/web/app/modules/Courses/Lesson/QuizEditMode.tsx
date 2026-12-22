import { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

import type { ReactNode } from "react";

// Edit mode mock for quizzes: question titles and answers are typed over in place. Nothing is
// saved; the text only changes on the page.
const QuizEditModeContext = createContext(false);

export const QuizEditModeProvider = ({ children }: { children: ReactNode }) => (
  <QuizEditModeContext.Provider value>{children}</QuizEditModeContext.Provider>
);

export const useIsQuizEditMode = () => useContext(QuizEditModeContext);

// The actions of the question being rendered (move, AI, delete), shown in its card's top row.
const QuestionActionsContext = createContext<ReactNode>(null);

export const QuestionActionsProvider = ({
  actions,
  children,
}: {
  actions: ReactNode;
  children: ReactNode;
}) => <QuestionActionsContext.Provider value={actions}>{children}</QuestionActionsContext.Provider>;

export const useQuestionActions = () => useContext(QuestionActionsContext);

// Same as a lesson block in edit mode: a dashed outline in the brand colour under the pointer and
// while typing.
export const INLINE_EDITABLE_CLASS_NAME =
  "-mx-mds-8 -my-mds-4 cursor-text rounded-mds-field-sm border border-dashed border-transparent px-mds-8 py-mds-4 outline-none transition-colors hover:border-primary-300 focus:border-primary-300 empty:before:pointer-events-none empty:before:text-neutral-400 empty:before:content-[attr(data-placeholder)]";

type InlineEditableTextProps = {
  text: string | null | undefined;
  placeholder?: string;
  className?: string;
  /** Question titles may hold formatting; they are shown as HTML. */
  asHtml?: boolean;
  id?: string;
};

/** Plain text outside quiz edit mode; in it, text you can type over, with a grey placeholder. */
export function InlineEditableText({
  text,
  placeholder,
  className,
  asHtml = false,
  id,
}: InlineEditableTextProps) {
  const { t } = useTranslation();
  const isEditMode = useIsQuizEditMode();

  if (!isEditMode) {
    if (asHtml) {
      return (
        <span id={id} className={className} dangerouslySetInnerHTML={{ __html: text ?? "" }} />
      );
    }
    return (
      <span id={id} className={className}>
        {text}
      </span>
    );
  }

  return (
    <span
      id={id}
      role="textbox"
      tabIndex={0}
      contentEditable
      suppressContentEditableWarning
      data-placeholder={
        placeholder ?? t("studentLessonView.editMode.newQuestion.answerPlaceholder")
      }
      // Inside an answer's label: typing must not pick the answer.
      onClick={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === "Escape") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        // Space would toggle the answer's radio or checkbox.
        event.stopPropagation();
      }}
      className={cn(INLINE_EDITABLE_CLASS_NAME, "inline-block min-w-[8rem]", className)}
      {...(asHtml ? { dangerouslySetInnerHTML: { __html: text ?? "" } } : { children: text })}
    />
  );
}
