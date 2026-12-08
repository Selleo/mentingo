import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useUpdateCourse } from "~/api/mutations/admin/useUpdateCourse";
import { BaseEditor } from "~/components/RichText/Editor";
import Viewer from "~/components/RichText/Viever";
import { cn } from "~/lib/utils";

import {
  COURSE_OVERVIEW_HANDLES,
  COURSE_SETTINGS_HANDLES,
} from "../../../../../e2e/data/courses/handles";
import { useCourseAccessProvider } from "../../context/CourseAccessProvider";

import type { SupportedLanguages } from "@repo/shared";
import type React from "react";

type CourseAboutDescriptionProps = {
  canEdit: boolean;
  idOrSlug: string;
  language: SupportedLanguages;
};

// Rich text keeps the design system body colour instead of the prose defaults.
const DESCRIPTION_TEXT_CLASS_NAME =
  "text-mds-text-body [--tw-prose-body:var(--mds-color-text-body)] [--tw-prose-bullets:var(--mds-color-text-body)] [--tw-prose-counters:var(--mds-color-text-body)]";

export function CourseAboutDescription({
  canEdit,
  idOrSlug,
  language,
}: CourseAboutDescriptionProps) {
  const { t } = useTranslation();
  const { course } = useCourseAccessProvider();
  const { mutateAsync: updateCourse } = useUpdateCourse();
  const editorWrapperRef = useRef<HTMLDivElement>(null);
  // Set by clicks anywhere in the editor's React tree, portaled toolbar dialogs included.
  const isPointerInsideEditorRef = useRef(false);
  const pendingBlurSaveRef = useRef<number | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState(course.description);

  useEffect(() => {
    if (!isEditing) setDescriptionDraft(course.description);
  }, [course.description, isEditing]);

  const saveDescription = async () => {
    setIsEditing(false);
    const normalizedDescription = descriptionDraft.trim();

    if (!normalizedDescription || normalizedDescription === course.description) {
      setDescriptionDraft(course.description);
      return;
    }

    // Shown at once; a failed save puts the old description back and shows an error toast.
    await updateCourse({
      courseId: course.id,
      data: { description: normalizedDescription, language },
      courseOverviewCache: { idOrSlug, language },
    }).catch(() => {});
  };

  // Kept in a ref so the document listeners below always save the latest draft.
  const saveDescriptionRef = useRef(saveDescription);
  saveDescriptionRef.current = saveDescription;

  useEffect(() => {
    if (!isEditing) return;

    const editorWrapper = editorWrapperRef.current;
    // The editor moves its text box into place while mounting, so focus it a frame later,
    // with the caret after the text so typing continues the description.
    const focusFrame = requestAnimationFrame(() => {
      const editable = editorWrapper?.querySelector<HTMLElement>('[contenteditable="true"]');
      if (!editable) return;

      editable.focus();
      const selection = window.getSelection();
      selection?.selectAllChildren(editable);
      selection?.collapseToEnd();
    });

    // Escape inside the editor throws the draft away, like the other inline fields.
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !editorWrapper?.contains(document.activeElement)) return;

      event.preventDefault();
      setDescriptionDraft(course.description);
      setIsEditing(false);
    };

    // Only a click outside the editor counts as done; clicks on its text, toolbar or the
    // toolbar's dialogs keep it open.
    const saveOnOutsidePointerDown = () => {
      const isPointerInsideEditor = isPointerInsideEditorRef.current;
      isPointerInsideEditorRef.current = false;

      if (!isPointerInsideEditor) void saveDescriptionRef.current();
    };

    document.addEventListener("keydown", cancelOnEscape);
    document.addEventListener("pointerdown", saveOnOutsidePointerDown);

    return () => {
      cancelAnimationFrame(focusFrame);
      if (pendingBlurSaveRef.current !== null) window.clearTimeout(pendingBlurSaveRef.current);
      pendingBlurSaveRef.current = null;
      document.removeEventListener("keydown", cancelOnEscape);
      document.removeEventListener("pointerdown", saveOnOutsidePointerDown);
    };
  }, [course.description, isEditing]);

  // Tabbing out to another control saves too. Focus moving nowhere (the editor re-mounting its
  // text box, a click on a non-focusable part) is left to the outside-click check above.
  // Focus moving into the toolbar's own pop-ups (the text style list, the link dialog) is still
  // inside the editor: they render outside the box, but their focus event reaches the wrapper
  // right after this blur and cancels the pending save.
  const handleEditorBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    if (!event.relatedTarget || event.currentTarget.contains(event.relatedTarget)) return;

    pendingBlurSaveRef.current = window.setTimeout(() => {
      pendingBlurSaveRef.current = null;
      void saveDescriptionRef.current();
    });
  };

  const handleEditorFocus = () => {
    if (pendingBlurSaveRef.current === null) return;

    window.clearTimeout(pendingBlurSaveRef.current);
    pendingBlurSaveRef.current = null;
  };

  if (!canEdit) {
    return (
      <div data-testid={COURSE_OVERVIEW_HANDLES.ABOUT_DESCRIPTION}>
        <Viewer
          content={course.description}
          style="prose"
          className={DESCRIPTION_TEXT_CLASS_NAME}
        />
      </div>
    );
  }

  if (!isEditing) {
    return (
      <div
        role="button"
        tabIndex={0}
        data-testid={COURSE_OVERVIEW_HANDLES.ABOUT_DESCRIPTION}
        aria-label={t("modernCourseView.about.editDescription")}
        onClick={() => setIsEditing(true)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setIsEditing(true);
          }
        }}
        className="-mx-3 cursor-text rounded-xl border-[1.5px] border-dashed border-transparent px-3 py-2 transition-colors hover:border-primary-300 hover:bg-primary-50 focus-visible:border-primary-300 focus-visible:outline-none"
      >
        {course.description ? (
          <Viewer
            content={course.description}
            style="prose"
            className={DESCRIPTION_TEXT_CLASS_NAME}
          />
        ) : (
          <p className="body-base text-mds-text-muted">
            {t("modernCourseView.overview.descriptionPlaceholder")}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      ref={editorWrapperRef}
      data-testid={COURSE_SETTINGS_HANDLES.DESCRIPTION_EDITOR}
      onBlur={handleEditorBlur}
      onFocus={handleEditorFocus}
      onPointerDown={() => {
        isPointerInsideEditorRef.current = true;
      }}
      className={cn(
        "-mx-3 rounded-xl border-[1.5px] border-primary-300 bg-white",
        DESCRIPTION_TEXT_CLASS_NAME,
      )}
    >
      <BaseEditor
        content={descriptionDraft}
        onChange={setDescriptionDraft}
        onCtrlSave={() => void saveDescription()}
        placeholder={t("modernCourseView.overview.descriptionPlaceholder")}
        // A short course description needs inline formatting and lists, not headings or blocks.
        compactToolbar
        // Text keeps the spot, size and colour it had before the click; the toolbar goes below it.
        parentClassName="flex min-w-0 flex-col rounded-xl border-0 bg-transparent focus-within:ring-0 [&>*:first-child]:order-last [&>*:first-child]:border-t [&>*:first-child]:border-mds-border [&_.ProseMirror]:leading-[1.75]"
        contentClassName="min-h-0"
        editorClassName={cn(
          "min-h-0 px-3 py-2 [&_li]:text-mds-text-body [&_p]:text-mds-text-body",
          DESCRIPTION_TEXT_CLASS_NAME,
        )}
      />
    </div>
  );
}
