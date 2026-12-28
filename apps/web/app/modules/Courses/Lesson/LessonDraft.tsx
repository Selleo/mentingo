import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import Viewer from "~/components/RichText/Viever";
import { RICH_TEXT_VIEWER_VARIANT } from "~/components/RichText/viewerTypes";
import { cn } from "~/lib/utils";
import { getLessonTypeTranslationKey } from "~/modules/Courses/CourseView/lessonTypes";

import { LESSON_PROTOTYPE_HANDLES } from "../../../../e2e/data/learning/handles";

import { LessonBlockInserter } from "./LessonBlockInserter";
import { LESSON_PROSE_CLASS_NAME } from "./LessonContentRenderer";
import {
  DraftAiMentorForm,
  DraftEmbedForm,
  DraftLiveTrainingForm,
  DraftScormForm,
} from "./LessonDraftForms";
import { useOptionalLessonEditor } from "./LessonEditorContext";
import { LESSON_KICKER_CLASS_NAME } from "./lessonKicker";
import { Questions } from "./Questions";
import { QuizSettingsBox } from "./QuizSettingsBox";

import type { LessonTypes } from "@repo/shared";
import type { Editor } from "@tiptap/react";
import type { GetCourseResponse } from "~/api/generated-api";

type DraftLessonProps = {
  type: LessonTypes;
  course: GetCourseResponse["data"];
  chapterId: string;
};

// Edit mode mock: a new, empty lesson of the chosen type, opened from "Add lesson". It looks and is
// edited like any lesson in edit mode, but nothing is saved.
export function DraftLesson({ type, course, chapterId }: DraftLessonProps) {
  const { t } = useTranslation();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const chapter = course.chapters.find(({ id }) => id === chapterId);

  // A new lesson starts with its title.
  useEffect(() => titleRef.current?.focus(), [type, chapterId]);

  const kickerParts = [
    chapter &&
      t("studentLessonView.editMode.draftLesson.chapter", { number: chapter.displayOrder }),
    t("studentLessonView.editMode.addLesson.newLesson"),
    t(getLessonTypeTranslationKey(type)),
  ].filter(Boolean);

  return (
    <div data-testid={LESSON_PROTOTYPE_HANDLES.NEW_LESSON} className="flex flex-col gap-mds-24">
      <div className="flex flex-col gap-mds-8">
        <p className={LESSON_KICKER_CLASS_NAME}>{kickerParts.join(" · ")}</p>
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/heading-has-content -- typed in place */}
        <h1
          key={`${type}:${chapterId}`}
          ref={titleRef}
          tabIndex={-1}
          contentEditable
          suppressContentEditableWarning
          data-placeholder={t("studentLessonView.editMode.draftLesson.titlePlaceholder")}
          onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== "Escape") return;
            event.preventDefault();
            event.currentTarget.blur();
          }}
          className="-mx-mds-8 -my-mds-4 min-w-0 cursor-text break-words rounded-mds-field-sm border border-dashed border-transparent px-mds-8 py-mds-4 font-mds-display text-mds-h2 font-semibold leading-tight text-mds-text outline-none transition-colors empty:before:pointer-events-none empty:before:text-neutral-400 empty:before:content-[attr(data-placeholder)] hover:border-primary-300 focus:border-primary-300"
        />
        {type === "quiz" && <QuizSettingsBox questionsCount={0} />}
      </div>
      <DraftLessonBody key={`${type}:${chapterId}`} type={type} />
    </div>
  );
}

function DraftLessonBody({ type }: { type: LessonTypes }) {
  return match(type)
    .with("content", () => <DraftContentEditor />)
    .with("quiz", () => (
      // An empty quiz: "Add question" is the only thing in it at first.
      <div className="flex flex-col gap-y-4">
        <Questions questions={[]} lessonId="draft" canAddQuestions />
      </div>
    ))
    .with("ai_mentor", () => <DraftAiMentorForm />)
    .with("embed", () => <DraftEmbedForm />)
    .with("scorm", () => <DraftScormForm />)
    .with("live_training", () => <DraftLiveTrainingForm />)
    .exhaustive();
}

// The same editor as a text lesson in edit mode (blocks, "Add block", the AI panel), empty.
// Its empty line shows the editor's own placeholder.
function DraftContentEditor() {
  const [editor, setEditor] = useState<Editor | null>(null);
  const setSharedEditor = useOptionalLessonEditor()?.setEditor;

  useEffect(() => {
    if (!setSharedEditor) return;
    setSharedEditor(editor);
    return () => setSharedEditor(null);
  }, [setSharedEditor, editor]);

  return (
    <div>
      <LessonBlockInserter enabled editor={editor}>
        <Viewer
          variant={RICH_TEXT_VIEWER_VARIANT.CONTENT}
          className={cn(LESSON_PROSE_CLASS_NAME, "min-h-40")}
          editable
          onEditorReady={setEditor}
          content=""
        />
      </LessonBlockInserter>
    </div>
  );
}
