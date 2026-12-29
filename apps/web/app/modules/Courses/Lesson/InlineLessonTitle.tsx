import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";
import { DiffText } from "~/modules/CourseAuthoring/review/DiffText";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

export const LESSON_TITLE_MAX_LENGTH = 250;

const TITLE_CLASS_NAME =
  "min-w-0 break-words font-mds-display text-mds-h2 font-semibold leading-tight text-mds-text";

type InlineLessonTitleProps = {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  invalid?: boolean;
  focusOnMount?: boolean;
};

export function InlineLessonTitle({
  value,
  onChange,
  onBlur,
  disabled,
  invalid,
  focusOnMount,
}: InlineLessonTitleProps) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);
  const original = useRef(value);

  // Let the browser own the caret. Only write through on external updates (e.g. recovery).
  useLayoutEffect(() => {
    if (heading.current && heading.current.textContent !== value)
      heading.current.textContent = value;
  }, [value]);

  useLayoutEffect(() => {
    if (focusOnMount) heading.current?.focus();
  }, [focusOnMount]);

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/heading-has-content -- typed in place
    <h1
      ref={heading}
      tabIndex={disabled ? -1 : 0}
      data-testid={LEARNING_HANDLES.LESSON_TITLE}
      data-placeholder={t("studentLessonView.editMode.draftLesson.titlePlaceholder")}
      aria-label={t("studentLessonView.inline.title")}
      data-invalid={invalid}
      contentEditable={disabled ? false : "plaintext-only"}
      suppressContentEditableWarning
      spellCheck
      onFocus={() => {
        original.current = value;
      }}
      onInput={(event) => {
        const element = event.currentTarget;
        const text = (element.textContent ?? "")
          .replace(/[\r\n]+/g, " ")
          .slice(0, LESSON_TITLE_MAX_LENGTH);
        if (!text || element.textContent !== text) {
          element.textContent = text;
          window.getSelection()?.collapse(element, element.childNodes.length);
        }
        onChange(text);
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || (event.key !== "Escape" && event.key !== "Enter"))
          return;
        event.preventDefault();
        if (event.key === "Escape") onChange(original.current);
        event.currentTarget.blur();
      }}
      onBlur={onBlur}
      className={cn(
        TITLE_CLASS_NAME,
        "focus:outline-none",
        !disabled &&
          "-mx-mds-8 -my-mds-4 cursor-text rounded-mds-field-sm border border-dashed border-transparent px-mds-8 py-mds-4 transition-colors empty:before:pointer-events-none empty:before:text-neutral-400 empty:before:content-[attr(data-placeholder)] hover:border-primary-300 focus:border-primary-300 data-[invalid=true]:border-mds-border-error",
      )}
    />
  );
}

/** The lesson title with the author's changes marked in it. */
export function LessonTitleDiff({ saved, mine }: { saved: string; mine: string }) {
  return (
    <h1 data-testid={LEARNING_HANDLES.LESSON_TITLE} className={TITLE_CLASS_NAME}>
      <DiffText before={saved} after={mine} />
    </h1>
  );
}
