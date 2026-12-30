import { zodResolver } from "@hookform/resolvers/zod";
import { ENTITY_TYPES, LESSON_TYPES } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useCreateContentLesson } from "~/api/mutations/admin/useCreateContentLesson";
import { useInitializeLessonContext } from "~/api/mutations/admin/useInitializeLessonContext";
import { useCurrentUser } from "~/api/queries";
import { useLessonAuthoring } from "~/api/queries/useLessonAuthoring";
import Viewer from "~/components/RichText/Viever";
import { RICH_TEXT_VIEWER_VARIANT } from "~/components/RichText/viewerTypes";
import { Form } from "~/components/ui/form";
import { LeaveModalProvider } from "~/context/LeaveModalContext";
import { cn } from "~/lib/utils";
import { contentLessonFormSchema } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/ContentLessonForm/validators/useContentLessonFormSchema";
import { getLessonTypeTranslationKey } from "~/modules/Courses/CourseView/lessonTypes";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { DraftAiMentorForm } from "./DraftAiMentorForm";
import { DraftLiveTrainingForm } from "./DraftLiveTrainingForm";
import { InlineQuizEditor } from "./InlineQuizEditor";
import { LessonBlockInserter } from "./LessonBlockInserter";
import { LESSON_PROSE_CLASS_NAME } from "./LessonContentRenderer";
import { DraftEmbedForm, DraftScormForm } from "./LessonDraftForms";
import { useOptionalLessonEditor } from "./LessonEditorContext";
import { LessonForm, type LessonFormProps, useLessonForm } from "./LessonForm";
import { LESSON_KICKER_CLASS_NAME } from "./lessonKicker";

import type { LessonTypes } from "@repo/shared";
import type { Editor } from "@tiptap/react";
import type { ReactNode } from "react";
import type { GetCourseResponse } from "~/api/generated-api";
import type { ContentLessonFormValues } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/ContentLessonForm/validators/useContentLessonFormSchema";

type DraftLessonProps = {
  type: LessonTypes;
  course: GetCourseResponse["data"];
  chapterId: string;
  lessonId?: string;
  kicker?: ReactNode;
  onClose?: () => void;
};

export function DraftLesson({
  type,
  course,
  chapterId,
  lessonId,
  kicker,
  onClose,
}: DraftLessonProps) {
  const { t } = useTranslation();
  const { data: user } = useCurrentUser();
  const language = useLanguageStore((state) => state.language);
  const chapter = course.chapters.find(({ id }) => id === chapterId);
  // New lessons start in the course's base language. Existing translations
  // use the selected language without unlocking structural changes.
  const locale =
    lessonId && course.availableLocales.includes(language) ? language : course.baseLanguage;
  const { data, isError } = useLessonAuthoring(
    {
      courseId: course.id,
      chapterId,
      type,
      lessonId,
      language: locale,
    },
    user?.id ?? "",
  );

  if (isError || !user || !chapter)
    return <p role="alert">{t("studentLessonView.inline.unavailable")}</p>;
  if (!data) return <p role="status">{t("studentLessonView.inline.loading")}</p>;

  const kickerParts = [
    t("studentLessonView.editMode.draftLesson.chapter", { number: chapter.displayOrder }),
    t("studentLessonView.editMode.addLesson.newLesson"),
    t(getLessonTypeTranslationKey(type)),
  ];
  const props: LessonFormProps = {
    target: data,
    kicker: kicker ?? <p className={LESSON_KICKER_CLASS_NAME}>{kickerParts.join(" · ")}</p>,
    onClose,
  };

  return (
    <LeaveModalProvider key={`${user.id}:${lessonId ?? chapterId}:${type}:${locale}`}>
      <div
        data-testid={lessonId ? LEARNING_HANDLES.INLINE_EDITOR : LEARNING_HANDLES.NEW_LESSON}
        className={cn(
          "flex min-w-0 flex-col gap-mds-24",
          lessonId && type === LESSON_TYPES.QUIZ && "gap-mds-16",
        )}
      >
        {match(type)
          .with(LESSON_TYPES.CONTENT, () => <DraftContentEditor {...props} />)
          .with(LESSON_TYPES.QUIZ, () => <InlineQuizEditor {...props} />)
          .with(LESSON_TYPES.AI_MENTOR, () => <DraftAiMentorForm {...props} />)
          .with(LESSON_TYPES.EMBED, () => <DraftEmbedForm {...props} />)
          .with(LESSON_TYPES.SCORM, () => <DraftScormForm {...props} />)
          .with(LESSON_TYPES.LIVE_TRAINING, () => <DraftLiveTrainingForm {...props} />)
          .exhaustive()}
      </div>
    </LeaveModalProvider>
  );
}

function DraftContentEditor(props: LessonFormProps) {
  const { t } = useTranslation();
  const session = useLessonForm(props);
  const { mutateAsync: create } = useCreateContentLesson();
  const { mutate: initialize, data: context } = useInitializeLessonContext();
  const started = useRef(false);
  const form = useForm<ContentLessonFormValues>({
    resolver: zodResolver(contentLessonFormSchema(t)),
    defaultValues: { title: "", description: "", type: LESSON_TYPES.CONTENT },
  });
  const description = useWatch({ control: form.control, name: "description" });
  const [editor, setEditor] = useState<Editor | null>(null);
  const setSharedEditor = useOptionalLessonEditor()?.setEditor;

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    initialize();
  }, [initialize]);
  useEffect(() => {
    setSharedEditor?.(editor);
    return () => setSharedEditor?.(null);
  }, [setSharedEditor, editor]);

  const submit = form.handleSubmit((values) =>
    session.commit(async ({ chapterId, writeGuard, remap }) => {
      const { data } = await create({
        data: {
          ...values,
          title: values.title.trim(),
          description: remap(values.description),
          chapterId,
          contextId: context?.contextId,
          writeGuard,
        },
      });
      return data.id;
    }),
  );

  return (
    <Form {...form}>
      <LessonForm
        session={session}
        kicker={props.kicker}
        submit={submit}
        validation={
          form.formState.errors.description?.message && (
            <p role="alert" className="text-destructive">
              {form.formState.errors.description.message}
            </p>
          )
        }
      >
        <LessonBlockInserter
          enabled
          editor={editor}
          assetLibrary={
            context && {
              entityType: ENTITY_TYPES.LESSON,
              contextId: context.contextId,
              language: props.target.language,
            }
          }
        >
          <Viewer
            variant={RICH_TEXT_VIEWER_VARIANT.CONTENT}
            className={cn(LESSON_PROSE_CLASS_NAME, "min-h-40")}
            editable={!session.isPending}
            onEditorReady={setEditor}
            content={description}
            ariaLabel={t("studentLessonView.inline.body")}
            onChange={(value) => form.setValue("description", value, { shouldDirty: true })}
            onSave={() => void submit()}
          />
        </LessonBlockInserter>
      </LessonForm>
    </Form>
  );
}
