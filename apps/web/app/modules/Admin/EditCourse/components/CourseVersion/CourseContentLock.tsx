import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { useStartCourseDraft } from "~/api/mutations/admin/useStartCourseDraft";
import { queryClient } from "~/api/queryClient";
import { cn } from "~/lib/utils";

import { COURSE_VERSION_HANDLES } from "../../../../../../e2e/data/courses/handles";

import { isDraftRequiredError, isEditingKey, isEditingTarget } from "./courseContentLock.utils";

import type { ReactNode } from "react";

type CourseContentLockProps = {
  courseId: string;
  isDraftRequired: boolean;
  children: ReactNode;
};

/** Events that only happen when something is changed: typing, picking, choosing a file, dropping. */
const CHANGE_EVENTS = ["beforeinput", "change", "drop"] as const;
const CLIPBOARD_EVENTS = ["paste", "cut"] as const;
const ACTIVATION_EVENTS = ["pointerdown", "click"] as const;

/**
 * Once learners have started the current version, its content cannot be changed in place. Reading
 * the curriculum stays free; the first change to it starts a draft of the next version instead of
 * being applied, and editing continues in the draft. Changes the browser events don't reveal, such
 * as a delete confirmed in a dialog, are refused by the API, and that refusal starts the draft.
 */
export const CourseContentLock = ({
  courseId,
  isDraftRequired,
  children,
}: CourseContentLockProps) => {
  const { t } = useTranslation();
  const contentRef = useRef<HTMLDivElement>(null);
  const { mutate: startDraft, isPending: isPreparingDraft } = useStartCourseDraft();
  const isIntercepting = isDraftRequired || isPreparingDraft;

  useEffect(() => {
    const content = contentRef.current;
    if (!content || !isIntercepting) return;

    const startDraftInsteadOfChange = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!isPreparingDraft) startDraft(courseId);
    };

    const interceptChange = (event: Event) => startDraftInsteadOfChange(event);

    const interceptEditingControl = (event: Event) => {
      if (isEditingTarget(event.target, { includeTextFields: false })) {
        startDraftInsteadOfChange(event);
      }
    };

    const interceptClipboardEdit = (event: Event) => {
      if (isEditingTarget(event.target, { includeTextFields: true })) {
        startDraftInsteadOfChange(event);
      }
    };

    const interceptEditingKey = (event: KeyboardEvent) => {
      if (isEditingKey(event)) startDraftInsteadOfChange(event);
    };

    CHANGE_EVENTS.forEach((type) => content.addEventListener(type, interceptChange, true));
    CLIPBOARD_EVENTS.forEach((type) =>
      content.addEventListener(type, interceptClipboardEdit, true),
    );
    ACTIVATION_EVENTS.forEach((type) =>
      content.addEventListener(type, interceptEditingControl, true),
    );
    content.addEventListener("keydown", interceptEditingKey, true);

    return () => {
      CHANGE_EVENTS.forEach((type) => content.removeEventListener(type, interceptChange, true));
      CLIPBOARD_EVENTS.forEach((type) =>
        content.removeEventListener(type, interceptClipboardEdit, true),
      );
      ACTIVATION_EVENTS.forEach((type) =>
        content.removeEventListener(type, interceptEditingControl, true),
      );
      content.removeEventListener("keydown", interceptEditingKey, true);
    };
  }, [courseId, isIntercepting, isPreparingDraft, startDraft]);

  useEffect(() => {
    if (!isDraftRequired) return;

    return queryClient.getMutationCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "error") return;
      if (isDraftRequiredError(event.action.error) && !isPreparingDraft) startDraft(courseId);
    });
  }, [courseId, isDraftRequired, isPreparingDraft, startDraft]);

  return (
    <div
      ref={contentRef}
      data-testid={isIntercepting ? COURSE_VERSION_HANDLES.LOCKED_CONTENT : undefined}
      aria-busy={isPreparingDraft || undefined}
      className="relative h-full"
    >
      <div className={cn("h-full", isPreparingDraft && "pointer-events-none opacity-60")}>
        {children}
      </div>
      {isPreparingDraft && (
        <div className="absolute inset-0 flex items-start justify-center pt-24">
          <span className="body-sm-md rounded-lg bg-white px-4 py-2 text-neutral-900 shadow-md">
            {t("courseVersion.bar.preparingDraft")}
          </span>
        </div>
      )}
    </div>
  );
};
