import { ArrowUp } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type {
  LessonNoteCommentPopoverProps,
  SelectionFloatProps,
} from "./LessonNoteCommentPopover.types";
import type { KeyboardEvent } from "react";

export const LESSON_NOTE_COMMENT_POPOVER_TEST_ID = "lesson-note-comment-popover";

/**
 * Sits above the selected lesson text, centred on it, but never past the lesson column's edges
 * (it would slide under the side navigation or the side column).
 */
export function SelectionFloat({ top, left, containerWidth, children }: SelectionFloatProps) {
  const floatRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    setWidth(floatRef.current?.offsetWidth ?? 0);
  }, [children]);

  const maxLeft = Math.max(0, containerWidth - width);
  const clampedLeft = Math.min(Math.max(left - width / 2, 0), maxLeft);

  return (
    <div
      ref={floatRef}
      className="absolute z-30 -translate-y-full pb-mds-8"
      // Transparent (not hidden) until measured, so the comment field can take focus at once.
      style={{ top, left: clampedLeft, opacity: width ? 1 : 0 }}
    >
      {children}
    </div>
  );
}

/** A comment for AI on the selected lesson text: Enter adds it as a note, Esc or a click away cancels. */
export function LessonNoteCommentPopover({
  onSubmit,
  onClose,
  placeholder,
  ...position
}: LessonNoteCommentPopoverProps) {
  const { t } = useTranslation();
  const [comment, setComment] = useState("");
  const popoverRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Opened by a click on purpose: the comment field takes the focus right away.
  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && popoverRef.current?.contains(event.target)) return;
      onClose();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [onClose]);

  const submit = () => {
    if (comment.trim()) onSubmit(comment.trim());
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <SelectionFloat {...position}>
      <div
        ref={popoverRef}
        data-testid={LESSON_NOTE_COMMENT_POPOVER_TEST_ID}
        className="flex w-80 items-end gap-mds-8 rounded-2xl border border-mds-border bg-mds-bg-surface p-mds-8 shadow-xl"
      >
        <textarea
          ref={textareaRef}
          rows={2}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={t("studentLessonView.editMode.aiNotes.commentLabel")}
          placeholder={placeholder ?? t("studentLessonView.editMode.aiNotes.commentPlaceholder")}
          className="min-h-0 flex-1 resize-none bg-transparent px-mds-4 py-mds-4 text-mds-body-sm text-mds-text outline-none placeholder:text-mds-text-muted"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!comment.trim()}
          aria-label={t("studentLessonView.editMode.aiNotes.addComment")}
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-contrast transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] disabled:pointer-events-none disabled:opacity-40"
        >
          <ArrowUp aria-hidden="true" className="size-4" strokeWidth={2.5} />
        </button>
      </div>
    </SelectionFloat>
  );
}
