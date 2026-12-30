import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, useFormContext, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useCreateQuizLesson } from "~/api/mutations/admin/useCreateQuizLesson";
import {
  equalQuizFields,
  quizDocument,
  readCurrentQuiz,
  useSaveInlineQuiz,
  type QuizDocument,
} from "~/api/mutations/useSaveInlineQuiz";
import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { Form } from "~/components/ui/form";
import { cn } from "~/lib/utils";
import {
  quizLessonFormSchema,
  type QuizLessonFormValues,
} from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/validators/quizLessonFormSchema";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";
import { SAVE_STATUS } from "~/modules/Editing/editableDocument.types";
import { useEditableDocument } from "~/modules/Editing/useEditableDocument";
import { useEditingRecovery } from "~/modules/Editing/useEditingRecovery";

import { InlineLessonTitle, LessonTitleDiff } from "./InlineLessonTitle";
import { InlineQuizQuestions } from "./InlineQuizQuestions";
import { InlineSaveStatus } from "./InlineSaveStatus";
import { useOptionalLessonEditor } from "./LessonEditorContext";
import { LessonForm, type LessonFormProps, useLessonForm } from "./LessonForm";
import { toQuizContent, toQuizForm, toQuizText } from "./quizAuthoring";
import { diffQuizQuestions, QuizSettingsDiff } from "./QuizDiff";
import { QuizSettingsBox } from "./QuizSettingsBox";
import { useLessonEditingPresence } from "./useLessonEditingPresence";

import type { TFunction } from "i18next";
import type { FocusEvent } from "react";

const recoveryKey = (userId: string, { target }: QuizDocument) =>
  [
    userId,
    target.courseId,
    target.writeGuard.courseVersionId,
    target.writeGuard.versionMinor,
    target.lessonId,
    target.language,
  ].join(":");

function quizSchema(t: TFunction) {
  return quizLessonFormSchema(t).superRefine((values, context) => {
    if (!values.questions.length)
      context.addIssue({
        code: "custom",
        path: ["questions"],
        message: t("adminCourseView.errors.lesson.questionsRequired"),
      });
  });
}

// Keep invalid cards editable, but never send a partial answer key. Point at
// each affected question after a save attempt instead of toasting per keystroke.
function useQuizErrors(show: boolean) {
  const { t } = useTranslation();
  const form = useFormContext<QuizLessonFormValues>();
  const issues = show ? quizSchema(t).safeParse(form.getValues()).error?.issues : undefined;
  const questions = new Map<number, string>();
  let message: string | undefined;
  for (const { path, message: detail } of issues ?? []) {
    const [field, index] = path;
    if (field === "questions" && typeof index === "number") {
      if (!questions.has(index)) questions.set(index, detail);
    } else message ??= detail;
  }
  return { questions, message, invalid: Boolean(issues?.length) };
}

function useUploads() {
  const [uploading, setUploading] = useState(false);
  const pending = useRef(new Set<string>());
  const onUploading = useCallback((id: string, active: boolean) => {
    if (active) pending.current.add(id);
    else pending.current.delete(id);
    setUploading(Boolean(pending.current.size));
  }, []);
  return { uploading, onUploading };
}

export function InlineQuizEditor(props: LessonFormProps) {
  const { t } = useTranslation();
  const form = useForm<QuizLessonFormValues>({
    defaultValues: toQuizForm(props.target.lesson),
    resolver: zodResolver(quizSchema(t)),
  });
  return (
    <Form {...form}>
      {props.target.lessonId ? (
        <SavedQuiz {...props} routeId={props.target.lessonId} />
      ) : (
        <NewQuiz {...props} />
      )}
    </Form>
  );
}

function NewQuiz(props: LessonFormProps) {
  const session = useLessonForm(props);
  const form = useFormContext<QuizLessonFormValues>();
  const { isSubmitted } = useFormState({ control: form.control });
  const questions = useWatch({ control: form.control, name: "questions" });
  const { mutateAsync: create } = useCreateQuizLesson();
  const { uploading, onUploading } = useUploads();
  const errors = useQuizErrors(isSubmitted);
  const submit = form.handleSubmit((values) =>
    session.commit(async (write) => {
      const response = await create({
        data: {
          ...write.remap(toQuizContent(values)),
          chapterId: write.chapterId,
          writeGuard: write.writeGuard,
        },
      });
      return response.data.id;
    }),
  );

  return (
    <LessonForm
      session={session}
      kicker={props.kicker}
      submit={submit}
      disabled={uploading}
      settings={<QuizSettingsBox questionsCount={questions.length} isStructureLocked={false} />}
      validation={
        errors.message && (
          <p role="alert" className="text-mds-body-sm text-destructive">
            {errors.message}
          </p>
        )
      }
    >
      <InlineQuizQuestions locked={false} errors={errors.questions} onUploading={onUploading} />
    </LessonForm>
  );
}

function SavedQuiz({ target, kicker, routeId }: LessonFormProps & { routeId: string }) {
  const { course } = useCourseAccessProvider();
  const { t } = useTranslation();
  const form = useFormContext<QuizLessonFormValues>();
  const { watch, reset, getValues } = form;
  const { mutateAsync: save } = useSaveInlineQuiz(course.slug);
  const { uploading, onUploading } = useUploads();
  const resetting = useRef(false);
  const setActions = useOptionalLessonEditor()?.setQuizActions;
  const [initial] = useState(() => quizDocument(target));
  const { data: user } = useCurrentUser();
  const { recovery, keepUnsaved, resolve } = useEditingRecovery<QuizDocument>({
    initial,
    keyOf: (quiz) => recoveryKey(user?.id ?? "", quiz),
    isRecoverable: ({ value }, original) =>
      Array.isArray(value.body?.questions) &&
      !(value.title === original.title && equalQuizFields(value.body, original.body)),
  });
  const { editor, state } = useEditableDocument<QuizDocument>({
    initial,
    fields: ["title", "body", "uploading"],
    equal: equalQuizFields,
    save: (base, changes) => save({ base, changes }),
    valid: ({ title, body, uploading }) =>
      !uploading && quizSchema(t).safeParse({ ...body, title }).success,
    onReplace: ({ title, body }) => {
      resetting.current = true;
      reset({ ...body, title });
      resetting.current = false;
    },
    // An interrupted photo upload cannot continue after a reload.
    onChange: (quiz, unsaved) => keepUnsaved(quiz, unsaved && { ...unsaved, uploading: false }),
  });
  const { base, status, value, conflict } = state;
  const locked = target.language !== target.baseLanguage;
  const disabled = recovery !== null || Boolean(conflict) || status === SAVE_STATUS.INVALIDATED;
  const hasPausedEdits = status === SAVE_STATUS.INVALIDATED && editor.hasPending();
  const comparedTo = conflict ?? (hasPausedEdits ? base : undefined);
  const errors = useQuizErrors(status === SAVE_STATUS.ERROR && !uploading);

  useEffect(() => {
    const observer = watch((_values, { name }) => {
      if (resetting.current) return;
      // RHF mutates nested arrays. In-flight saves and conflict resolution must
      // retain the exact question snapshot that was sent.
      const { title, ...body } = structuredClone(getValues());
      editor.update({ title, body }, name === "title" ? null : undefined);
    });
    return () => observer.unsubscribe();
  }, [editor, getValues, watch]);

  useEffect(() => {
    if (editor.snapshot().value.uploading !== uploading) editor.update({ uploading });
  }, [editor, uploading]);

  useEffect(() => {
    setActions?.({ routeId, savedTitle: base.title, flush: editor.flush });
    return () => setActions?.(null);
  }, [base.title, editor, routeId, setActions]);

  const refresh = useCallback(
    async (revision?: number) => {
      await editor.pendingSave();
      const before = editor.snapshot();
      const currentRevision =
        (before.conflict ?? before.base).target.writeGuard.expectedRevision ?? 0;
      if (before.status === SAVE_STATUS.INVALIDATED || (revision && revision <= currentRevision))
        return;
      try {
        const current = await readCurrentQuiz(before.base.target);
        if (editor.snapshot().base !== before.base) return;
        if (!current) editor.invalidate();
        else if ((current.target.writeGuard.expectedRevision ?? 0) > currentRevision)
          editor.refresh(current);
      } catch {
        // A transient read failure leaves the guarded write and retry path intact.
      }
    },
    [editor],
  );
  const editors = useLessonEditingPresence(
    {
      id: base.target.lessonId ?? routeId,
      language: target.language,
      courseId: target.courseId,
    },
    refresh,
    status !== SAVE_STATUS.INVALIDATED,
  );

  const flushOnBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!disabled && !uploading && !event.currentTarget.contains(event.relatedTarget))
      void editor.flush();
  };

  return (
    <>
      <div className={comparedTo ? "contents" : "flex min-w-0 flex-col gap-mds-8"}>
        <InlineSaveStatus
          editor={editor}
          kicker={kicker}
          status={status}
          isDraft={base.target.writeGuard.versionMinor === null}
          editors={editors}
          invalidMessage={
            errors.invalid
              ? (errors.message ?? t("studentLessonView.inline.invalidQuiz"))
              : undefined
          }
          recovery={Boolean(recovery)}
          resolveRecovery={(restore) => resolve(editor, restore)}
          getUnsavedText={() => toQuizText({ title: value.title, questions: value.body.questions })}
          hasUnsavedChanges={Boolean(comparedTo)}
        />
        {comparedTo ? (
          <LessonTitleDiff saved={comparedTo.title} mine={value.title} />
        ) : (
          <InlineLessonTitle
            value={value.title}
            disabled={disabled}
            onChange={(title) => form.setValue("title", title, { shouldDirty: true })}
            onBlur={() => void editor.flush()}
          />
        )}
        <div
          inert={disabled ? "" : undefined}
          className={cn(disabled && "opacity-60")}
          onBlur={flushOnBlur}
        >
          <QuizSettingsBox
            questionsCount={value.body.questions.length}
            isStructureLocked={locked}
          />
        </div>
        {comparedTo && <QuizSettingsDiff saved={comparedTo.body} mine={value.body} />}
      </div>
      <div
        inert={disabled ? "" : undefined}
        className={cn(disabled && !comparedTo && "opacity-60")}
        onBlur={flushOnBlur}
      >
        <InlineQuizQuestions
          locked={locked}
          onUploading={onUploading}
          errors={errors.questions}
          changes={comparedTo && diffQuizQuestions(comparedTo.body, value.body)}
        />
      </div>
    </>
  );
}
