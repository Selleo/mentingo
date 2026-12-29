import { Check } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { useToast } from "~/components/ui/use-toast";
import { SAVE_STATUS, type SaveStatus } from "~/modules/Editing/editableDocument.types";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { LessonEditors } from "./LessonEditors";

import type { LessonEditingPresence } from "@repo/shared";

export function InlineSaveStatus({
  editor,
  kicker,
  status,
  isDraft,
  editors,
  invalid,
  conflictTitle,
  preview,
  recovery,
  resolveRecovery,
  getUnsavedText,
}: {
  editor: {
    flush: () => Promise<boolean>;
    discard: () => void;
    resolve: (keep: boolean) => Promise<boolean> | undefined;
  };
  kicker: ReactNode;
  status: SaveStatus;
  isDraft: boolean;
  editors: LessonEditingPresence["editors"];
  invalid: boolean;
  conflictTitle?: string;
  preview?: ReactNode;
  recovery?: boolean;
  resolveRecovery?: (restore: boolean) => void;
  /** For editors whose locked fields cannot be selected. */
  getUnsavedText?: () => string;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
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

  const copyUnsavedText = async (getText: () => string) => {
    try {
      await navigator.clipboard.writeText(getText());
      toast({ description: t("studentLessonView.inline.copied") });
    } catch {
      toast({ description: t("studentLessonView.inline.copyError"), variant: "destructive" });
    }
  };
  const copyButton = getUnsavedText && (
    <Button
      size="sm"
      variant="outline"
      data-testid={LEARNING_HANDLES.INLINE_COPY}
      onClick={() => void copyUnsavedText(getUnsavedText)}
    >
      {t("studentLessonView.inline.copy")}
    </Button>
  );

  return (
    <>
      <div
        ref={header}
        className="flex scroll-mt-[calc(var(--top-bar-height)+var(--mds-space-16))] flex-wrap items-center justify-between gap-x-mds-12 gap-y-mds-4 [&>p]:grow"
      >
        {kicker}
        <div
          role="status"
          data-testid={LEARNING_HANDLES.INLINE_STATUS}
          data-state={status}
          className="flex min-h-[1lh] empty:hidden basis-full flex-wrap items-center gap-mds-8 text-mds-body-sm leading-tight text-mds-text-secondary sm:basis-auto"
        >
          {isDraft && (
            <span
              className="rounded-mds-field-sm bg-primary-100 px-mds-8 py-mds-4 font-medium text-primary-700"
              data-testid={LEARNING_HANDLES.INLINE_DRAFT}
            >
              {t("studentLessonView.inline.draft")}
            </span>
          )}
          <LessonEditors editors={editors} />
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
                  !invalid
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
              {copyButton}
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
      {recovery && resolveRecovery && status !== SAVE_STATUS.INVALIDATED && (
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
      {conflictTitle !== undefined && (
        <div
          role="alert"
          data-testid={LEARNING_HANDLES.INLINE_CONFLICT}
          className="flex min-w-0 flex-col gap-mds-12 break-words rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-16"
        >
          <strong>{t("studentLessonView.inline.conflict")}</strong>
          <details>
            <summary className="cursor-pointer">{t("studentLessonView.inline.review")}</summary>
            <p className="font-semibold">{conflictTitle}</p>
            {preview}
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
            {copyButton}
          </div>
        </div>
      )}
    </>
  );
}
