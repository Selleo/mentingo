import { Check, Users } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { useInlineLesson, type InlineLesson } from "~/api/queries/useInlineLesson";
import { ContentEditor } from "~/components/RichText/Editor";
import Viewer from "~/components/RichText/Viever";
import { RICH_TEXT_VIEWER_VARIANT } from "~/components/RichText/viewerTypes";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { SAVE_STATUS } from "~/modules/Editing/editableDocument.types";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { LessonBlockInserter } from "./LessonBlockInserter";
import { LESSON_PROSE_CLASS_NAME } from "./LessonContentRenderer";
import { LESSON_TITLE_MAX_LENGTH, useInlineLessonSession } from "./useInlineLessonSession";

import type { SupportedLanguages } from "@repo/shared";

type InlineLessonEditorProps = {
  routeId: string;
  userId: string;
  language: SupportedLanguages;
  kicker: React.ReactNode;
  fallback: React.ReactNode;
};

export default function InlineLessonEditor({
  routeId,
  userId,
  language,
  kicker,
  fallback,
}: InlineLessonEditorProps) {
  const { t } = useTranslation();
  const { data, isError } = useInlineLesson(routeId, language, userId);
  if (!data && isError)
    return (
      <>
        <p role="status">{t("studentLessonView.inline.unavailable")}</p>
        {fallback}
      </>
    );
  if (!data) return <p role="status">{t("studentLessonView.inline.loading")}</p>;
  return <EditingSession routeId={routeId} initial={data} userId={userId} kicker={kicker} />;
}

type EditingSessionProps = Pick<InlineLessonEditorProps, "routeId" | "userId" | "kicker"> & {
  initial: InlineLesson;
};

function EditingSession({ routeId, initial, userId, kicker }: EditingSessionProps) {
  const { t } = useTranslation();
  const {
    editor,
    state,
    editable,
    recovery,
    resolveRecovery,
    tiptap,
    setTiptap,
    body,
    changeBody,
    others,
  } = useInlineLessonSession(routeId, userId, initial);
  const { base, value, status, conflict } = state;
  const header = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A conflicting edit or a version change makes the body read-only. Make the
    // reason and resolution accessible even at the bottom of a long lesson.
    if (status === SAVE_STATUS.CONFLICT || status === SAVE_STATUS.INVALIDATED) {
      header.current?.scrollIntoView({ block: "nearest" });
    }
  }, [status]);
  const discardAndReload = () => {
    editor.discard();
    window.location.reload();
  };

  return (
    <section
      className="flex min-w-0 flex-col gap-mds-12"
      data-testid={LEARNING_HANDLES.INLINE_EDITOR}
    >
      <div
        ref={header}
        className="flex scroll-mt-[calc(var(--top-bar-height)+var(--mds-space-16))] flex-wrap items-center justify-between gap-x-mds-12 gap-y-mds-4"
      >
        {kicker}
        <div
          role="status"
          data-testid={LEARNING_HANDLES.INLINE_STATUS}
          data-state={status}
          className="flex min-h-[1lh] basis-full flex-wrap items-center gap-mds-8 text-mds-body-sm leading-tight text-mds-text-secondary sm:basis-auto"
        >
          {base.versionMinor === null && (
            <span
              className="rounded-mds-field-sm bg-primary-100 px-mds-8 py-mds-4 font-medium text-primary-700"
              data-testid={LEARNING_HANDLES.INLINE_DRAFT}
            >
              {t("studentLessonView.inline.draft")}
            </span>
          )}
          {others > 0 && (
            <span
              className="inline-flex items-center gap-mds-4"
              data-testid={LEARNING_HANDLES.INLINE_PRESENCE}
            >
              <Users aria-hidden className="size-4" />
              {t("studentLessonView.inline.presence")}
            </span>
          )}
          {status === SAVE_STATUS.DIRTY && t("studentLessonView.inline.dirty")}
          {status === SAVE_STATUS.SAVING && t("studentLessonView.inline.saving")}
          {status === SAVE_STATUS.SAVED && (
            <span className="inline-flex items-center gap-mds-4">
              <Check aria-hidden className="size-4" />
              {t("studentLessonView.inline.saved")}
            </span>
          )}
          {status === SAVE_STATUS.ERROR && (
            <>
              <span className="text-destructive">
                {t(
                  value.title.trim()
                    ? "studentLessonView.inline.error"
                    : "studentLessonView.inline.invalidContent",
                )}
              </span>
              <Button
                size="sm"
                data-testid={LEARNING_HANDLES.INLINE_RETRY}
                onClick={() => void editor.flush()}
              >
                {t("studentLessonView.inline.retry")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                data-testid={LEARNING_HANDLES.INLINE_DISCARD}
                onClick={() => editor.discard()}
              >
                {t("studentLessonView.inline.discard")}
              </Button>
            </>
          )}
          {status === SAVE_STATUS.INVALIDATED && (
            <>
              {t("studentLessonView.inline.versionChanged")}
              <Button
                variant="outline"
                size="sm"
                data-testid={LEARNING_HANDLES.INLINE_RELOAD}
                onClick={discardAndReload}
              >
                {t("studentLessonView.inline.reload")}
              </Button>
            </>
          )}
        </div>
      </div>
      {recovery && status !== SAVE_STATUS.INVALIDATED && (
        <div role="alert" className="flex flex-wrap items-center gap-mds-8">
          {t("studentLessonView.inline.recover")}
          <Button
            size="sm"
            data-testid={LEARNING_HANDLES.INLINE_RESTORE}
            onClick={() => resolveRecovery(true)}
          >
            {t("studentLessonView.inline.restore")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            data-testid={LEARNING_HANDLES.INLINE_DISCARD}
            onClick={() => resolveRecovery(false)}
          >
            {t("studentLessonView.inline.discard")}
          </Button>
        </div>
      )}
      {conflict && (
        <div
          role="alert"
          data-testid={LEARNING_HANDLES.INLINE_CONFLICT}
          className="flex min-w-0 flex-col gap-mds-12 break-words rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-16"
        >
          <strong>{t("studentLessonView.inline.conflict")}</strong>
          <details>
            <summary className="cursor-pointer">{t("studentLessonView.inline.review")}</summary>
            <p className="font-semibold">{conflict.title}</p>
            <Viewer variant={RICH_TEXT_VIEWER_VARIANT.CONTENT} content={conflict.description} />
          </details>
          <div className="flex flex-wrap gap-mds-8">
            <Button
              size="sm"
              data-testid={LEARNING_HANDLES.INLINE_USE_LATEST}
              onClick={() => void editor.resolve(false)}
            >
              {t("studentLessonView.inline.latest")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              data-testid={LEARNING_HANDLES.INLINE_KEEP_MINE}
              onClick={() => void editor.resolve(true)}
            >
              {t("studentLessonView.inline.keep")}
            </Button>
          </div>
        </div>
      )}
      <h1 className="-mx-mds-8 grid min-w-0 grid-cols-1 font-mds-display text-mds-h2 font-semibold leading-tight text-mds-text">
        {/* Size the title as text, including on browsers without field-sizing.
            Grid also responds to changes in the sidebar width and font loading. */}
        <span
          aria-hidden
          className="invisible col-start-1 row-start-1 whitespace-pre-wrap px-mds-8 py-mds-4 [overflow-wrap:anywhere]"
        >
          {value.title || "\u00a0"}
        </span>
        <textarea
          data-testid={LEARNING_HANDLES.LESSON_TITLE}
          aria-label={t("studentLessonView.inline.title")}
          readOnly={!editable}
          maxLength={LESSON_TITLE_MAX_LENGTH}
          rows={1}
          aria-invalid={status === SAVE_STATUS.ERROR && !value.title.trim()}
          className="col-start-1 row-start-1 min-w-0 w-full resize-none overflow-hidden rounded-mds-field-sm bg-transparent px-mds-8 pt-mds-4 outline-none [overflow-wrap:anywhere] hover:ring-1 hover:ring-primary-300 focus-visible:ring-2 focus-visible:ring-mds-focus-ring aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-mds-border-error"
          value={value.title}
          onChange={(event) =>
            editor.update({ title: event.target.value.replace(/[\r\n]+/g, " ") }, null)
          }
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || (event.key !== "Escape" && event.key !== "Enter"))
              return;
            event.preventDefault();
            if (event.key === "Escape") editor.update({ title: base.title }, null);
            event.currentTarget.blur();
          }}
          onBlur={() => {
            if (editable) void editor.flush();
          }}
        />
      </h1>
      <LessonBlockInserter
        enabled={editable}
        editor={tiptap}
        onStructureChange={() => {
          if (!tiptap) return;
          changeBody(tiptap.getHTML(), true);
        }}
      >
        <ContentEditor
          compactToolbar
          onEditorReady={setTiptap}
          editable={editable}
          content={body}
          ariaLabel={t("studentLessonView.inline.body")}
          parentClassName={cn(
            "overflow-visible border-mds-border [&>[role=toolbar]]:border-b [&>[role=toolbar]]:border-mds-border [&_.ProseMirror]:leading-relaxed",
            LESSON_PROSE_CLASS_NAME,
          )}
          editorClassName={cn(editable && "pt-mds-48 pb-mds-32")}
          onChange={changeBody}
          onCtrlSave={() => void editor.flush()}
          onBlur={() => {
            if (editable) void editor.flush();
          }}
        />
      </LessonBlockInserter>
    </section>
  );
}
