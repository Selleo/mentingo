import { Check, CircleAlert, History, Loader2, Lock, Users } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { useToast } from "~/components/ui/use-toast";
import { SAVE_STATUS, type SaveStatus } from "~/modules/Editing/editableDocument.types";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { LessonEditors } from "./LessonEditors";
import { LessonNotice } from "./LessonNotice";

import type { LessonEditingPresence } from "@repo/shared";

type InlineSaveStatusProps = {
  editor: {
    flush: () => Promise<boolean>;
    discard: () => void;
    resolve: (keep: boolean) => Promise<boolean> | undefined;
  };
  kicker: ReactNode;
  status: SaveStatus;
  isDraft: boolean;
  editors: LessonEditingPresence["editors"];
  /** Why the current content cannot be saved. */
  invalidMessage?: string;
  /** The lesson below marks edits that are not saved. */
  hasUnsavedChanges?: boolean;
  recovery: boolean;
  resolveRecovery: (restore: boolean) => void;
  getUnsavedText: () => string;
};

export function InlineSaveStatus({
  editor,
  kicker,
  status,
  isDraft,
  editors,
  invalidMessage,
  hasUnsavedChanges,
  recovery,
  resolveRecovery,
  getUnsavedText,
}: InlineSaveStatusProps) {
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

  const copyUnsavedText = async () => {
    try {
      await navigator.clipboard.writeText(getUnsavedText());
      toast({ description: t("studentLessonView.inline.copied") });
    } catch {
      toast({ description: t("studentLessonView.inline.copyError"), variant: "destructive" });
    }
  };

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
          {status === SAVE_STATUS.DIRTY && (
            <SaveProgress icon={<span className="mx-mds-4 size-2 rounded-full bg-warning-500" />}>
              {t("studentLessonView.inline.dirty")}
            </SaveProgress>
          )}
          {status === SAVE_STATUS.SAVING && (
            <SaveProgress
              icon={<Loader2 className="size-4 animate-spin motion-reduce:animate-none" />}
            >
              {t("studentLessonView.inline.saving")}
            </SaveProgress>
          )}
          {status === SAVE_STATUS.SAVED && (
            <SaveProgress icon={<Check className="size-4 text-success-600" />}>
              {t("studentLessonView.inline.saved")}
            </SaveProgress>
          )}
        </div>
      </div>
      {status === SAVE_STATUS.ERROR && (
        <LessonNotice
          tone="error"
          icon={CircleAlert}
          title={t("studentLessonView.inline.error")}
          description={invalidMessage ?? t("studentLessonView.inline.errorHint")}
          actions={
            <>
              <Button
                size="sm"
                variant="outline"
                data-testid={LEARNING_HANDLES.INLINE_DISCARD}
                onClick={() => editor.discard()}
              >
                {t("studentLessonView.inline.discard")}
              </Button>
              <Button
                size="sm"
                data-testid={LEARNING_HANDLES.INLINE_RETRY}
                onClick={() => void editor.flush()}
              >
                {t("studentLessonView.inline.retry")}
              </Button>
            </>
          }
        />
      )}
      {status === SAVE_STATUS.INVALIDATED && (
        <LessonNotice
          tone="warning"
          isSticky
          icon={Lock}
          title={t("studentLessonView.inline.lockedTitle")}
          description={t(
            hasUnsavedChanges
              ? "studentLessonView.inline.lockedUnsavedHint"
              : "studentLessonView.inline.lockedHint",
          )}
          actions={
            <>
              {hasUnsavedChanges && (
                <Button
                  size="sm"
                  variant="outline"
                  data-testid={LEARNING_HANDLES.INLINE_COPY}
                  onClick={() => void copyUnsavedText()}
                >
                  {t("studentLessonView.inline.copy")}
                </Button>
              )}
              <Button
                size="sm"
                data-testid={LEARNING_HANDLES.INLINE_RELOAD}
                onClick={discardAndReload}
              >
                {t(
                  hasUnsavedChanges
                    ? "studentLessonView.inline.reload"
                    : "studentLessonView.inline.loadLatest",
                )}
              </Button>
            </>
          }
        />
      )}
      {recovery && status !== SAVE_STATUS.INVALIDATED && (
        <LessonNotice
          tone="info"
          icon={History}
          title={t("studentLessonView.inline.recoverTitle")}
          description={t("studentLessonView.inline.recoverHint")}
          actions={
            <>
              <Button
                size="sm"
                variant="outline"
                data-testid={LEARNING_HANDLES.INLINE_DISCARD}
                onClick={() => resolveRecovery(false)}
              >
                {t("studentLessonView.inline.discard")}
              </Button>
              <Button
                size="sm"
                data-testid={LEARNING_HANDLES.INLINE_RESTORE}
                onClick={() => resolveRecovery(true)}
              >
                {t("studentLessonView.inline.restore")}
              </Button>
            </>
          }
        />
      )}
      {status === SAVE_STATUS.CONFLICT && (
        <LessonNotice
          tone="warning"
          isSticky
          icon={Users}
          title={t("studentLessonView.inline.conflictTitle")}
          description={t("studentLessonView.inline.conflictHint")}
          testId={LEARNING_HANDLES.INLINE_CONFLICT}
          actions={
            <>
              <Button
                size="sm"
                variant="outline"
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
            </>
          }
        />
      )}
    </>
  );
}

function SaveProgress({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-mds-4">
      <span aria-hidden className="grid place-items-center">
        {icon}
      </span>
      {children}
    </span>
  );
}
