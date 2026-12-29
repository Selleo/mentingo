import { useBeforeUnload, useBlocker, useNavigate } from "@remix-run/react";
import { isAxiosError } from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFormContext, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useCommitLessonForm, type LessonCommit } from "~/api/mutations/useCommitLessonForm";
import { getCourseQueryKey } from "~/api/queries/useCourse";
import { queryClient } from "~/api/queryClient";
import { Button } from "~/components/ui/button";
import { useLeaveModal } from "~/context/LeaveModalContext";
import { cn } from "~/lib/utils";
import LeaveConfirmationModal from "~/modules/Admin/components/LeaveConfirmationModal";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { InlineLessonTitle } from "./InlineLessonTitle";
import { useOptionalLessonEditor } from "./LessonEditorContext";

import type { ReactNode } from "react";
import type { LessonAuthoringTarget } from "~/api/queries/useLessonAuthoring";

// Keep the original lesson form contrast without changing the shared input,
// date picker or select styles on other pages.
export const LESSON_FORM_FIELD_STYLES =
  "[&_.bg-mds-bg-field:not(:focus):not([aria-invalid=true])]:border-mds-border-strong";

export type LessonFormProps = {
  target: LessonAuthoringTarget;
  kicker: ReactNode;
  onClose?: () => void;
};

export function useLessonForm({ target, onClose }: LessonFormProps) {
  const { course } = useCourseAccessProvider();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { mutateAsync, isPending, error } = useCommitLessonForm(target, course.slug);
  const completed = useRef(false);
  const submitting = useRef(false);

  const close = () => {
    if (onClose) onClose();
    else navigate(`/course/${course.slug}`);
  };

  const commit = async (write: LessonCommit) => {
    if (submitting.current || completed.current) return;
    submitting.current = true;
    try {
      const lessonId = await mutateAsync(write);
      completed.current = true;
      // The course contains the authoritative table of contents, possibly with
      // new chapter and lesson ids after a version handoff.
      await queryClient.invalidateQueries({ queryKey: getCourseQueryKey(course.slug) });
      if (target.lessonId === lessonId && onClose) {
        await queryClient.invalidateQueries({ queryKey: ["lesson", lessonId] });
        onClose();
      } else {
        navigate(`/course/${course.slug}/lesson/${lessonId}`, { replace: true });
      }
    } catch {
      // Keep every input mounted. The error appears beside the save button.
    } finally {
      submitting.current = false;
    }
  };

  const key = isAxiosError(error) ? error.response?.data?.message : error?.message;
  const message =
    error &&
    t(
      typeof key === "string" && key.startsWith("studentLessonView.inline.")
        ? key
        : "studentLessonView.inline.error",
    );
  return { commit, close, isPending, message, completed };
}

export function LessonForm({
  children,
  kicker,
  session,
  submit,
  extraDirty = false,
  settings,
  disabled = false,
  validation,
}: {
  children: ReactNode;
  kicker: ReactNode;
  session: ReturnType<typeof useLessonForm>;
  submit: () => Promise<void>;
  extraDirty?: boolean;
  disabled?: boolean;
  settings?: ReactNode;
  validation?: ReactNode;
}) {
  const { t } = useTranslation();
  const form = useFormContext<{ title: string }>();
  const { isDirty, errors, isSubmitting } = useFormState({ control: form.control });
  const title = useWatch({ control: form.control, name: "title" });
  const { isCurrentFormDirty } = useLeaveModal();
  const { completed, close, isPending, message } = session;
  const busy = isPending || isSubmitting;
  const dirty = isDirty || isCurrentFormDirty || extraDirty;
  const shouldBlock = useCallback(
    () => !completed.current && (dirty || busy),
    [busy, completed, dirty],
  );
  const blocker = useBlocker(shouldBlock);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const cancel = () => {
    if (busy) return;
    if (dirty) setConfirmCancel(true);
    else close();
  };
  const discard = () => {
    completed.current = true;
    if (blocker.state === "blocked") blocker.proceed();
    else close();
  };
  const setFormBusy = useOptionalLessonEditor()?.setFormBusy;

  useEffect(() => {
    setFormBusy?.(dirty || busy);
    return () => setFormBusy?.(false);
  }, [busy, dirty, setFormBusy]);

  useBeforeUnload(
    useCallback(
      (event) => {
        if (!shouldBlock()) return;
        event.preventDefault();
        event.returnValue = true;
      },
      [shouldBlock],
    ),
  );

  const save = async () => {
    if (disabled || busy) return;
    if (!title?.trim()) {
      form.setError("title", {
        message: t("adminCourseView.curriculum.lesson.validation.titleRequired"),
      });
      return;
    }
    await submit();
  };

  return (
    <>
      <div className="flex flex-col gap-mds-8">
        {kicker}
        <InlineLessonTitle
          value={title ?? ""}
          disabled={busy}
          invalid={Boolean(errors.title)}
          focusOnMount={!title}
          onChange={(value) =>
            form.setValue("title", value, {
              shouldDirty: true,
              shouldValidate: Boolean(errors.title),
            })
          }
        />
        {errors.title?.message && (
          <p role="alert" className="text-mds-body-sm text-destructive">
            {errors.title.message}
          </p>
        )}
        {settings}
      </div>
      <div inert={busy ? "" : undefined} className={cn("min-w-0", LESSON_FORM_FIELD_STYLES)}>
        {children}
      </div>
      {validation}
      {message && (
        <p role="alert" className="text-mds-body-sm text-destructive">
          {message}
        </p>
      )}
      <div className="flex items-center justify-end gap-mds-8">
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid={LEARNING_HANDLES.INLINE_LESSON_CANCEL}
          disabled={busy}
          onClick={cancel}
        >
          {t("common.button.cancel")}
        </Button>
        <Button
          type="button"
          size="sm"
          data-testid={LEARNING_HANDLES.INLINE_LESSON_SAVE}
          disabled={busy || disabled}
          onClick={() => void save()}
        >
          {busy ? t("studentLessonView.inline.saving") : t("common.button.save")}
        </Button>
      </div>
      <LeaveConfirmationModal
        open={(confirmCancel || blocker.state === "blocked") && !busy && !completed.current}
        onCancel={() => {
          setConfirmCancel(false);
          blocker.reset?.();
        }}
        onDiscard={discard}
      />
    </>
  );
}
