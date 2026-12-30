import { useEffect, useRef } from "react";

import { useStartCourseDraft } from "~/api/mutations/admin/useStartCourseDraft";
import { registerDraftStarter, startDraftInBackground } from "~/api/utils/courseDraftHandoff";

import { COURSE_VERSION_HANDLES } from "../../../../../../e2e/data/courses/handles";

import { isEditingKey, isEditingTarget } from "./courseContentLock.utils";

import type { ReactNode } from "react";

type CourseContentLockProps = {
  courseId: string;
  canStartDraft: boolean;
  isDraftRequired: boolean;
  children: ReactNode;
};

/** Events that only happen when something is changed: typing, picking, choosing a file, dropping. */
const CHANGE_EVENTS = ["beforeinput", "change", "drop"] as const;
const CLIPBOARD_EVENTS = ["paste", "cut"] as const;
const ACTIVATION_EVENTS = ["pointerdown", "click"] as const;

/**
 * Once learners have started the current version, its content cannot be changed in place. The
 * first change to it starts a draft of the next version in the background while editing goes on:
 * saves wait for the draft and are sent to it, and the editor moves onto the draft keeping what
 * was typed. Changes the browser events don't reveal, such as a delete confirmed in a dialog, are
 * refused by the API, and that refusal starts the draft and sends the change again. The refusal
 * does so even when the editor still thinks no draft is needed, for example when a learner started
 * the course after the editor last checked.
 */
export const CourseContentLock = ({
  courseId,
  canStartDraft,
  isDraftRequired,
  children,
}: CourseContentLockProps) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const { mutateAsync: startDraft } = useStartCourseDraft();

  useEffect(() => {
    if (!canStartDraft) return;

    return registerDraftStarter(courseId, () => startDraft(courseId));
  }, [courseId, canStartDraft, startDraft]);

  useEffect(() => {
    const content = contentRef.current;
    if (!content || !isDraftRequired) return;

    const startDraftOnChange = () => void startDraftInBackground(courseId);

    const startDraftOnEditingControl = (event: Event) => {
      if (isEditingTarget(event.target, { includeTextFields: false })) startDraftOnChange();
    };

    const startDraftOnClipboardEdit = (event: Event) => {
      if (isEditingTarget(event.target, { includeTextFields: true })) startDraftOnChange();
    };

    const startDraftOnEditingKey = (event: KeyboardEvent) => {
      if (isEditingKey(event)) startDraftOnChange();
    };

    CHANGE_EVENTS.forEach((type) => content.addEventListener(type, startDraftOnChange, true));
    CLIPBOARD_EVENTS.forEach((type) =>
      content.addEventListener(type, startDraftOnClipboardEdit, true),
    );
    ACTIVATION_EVENTS.forEach((type) =>
      content.addEventListener(type, startDraftOnEditingControl, true),
    );
    content.addEventListener("keydown", startDraftOnEditingKey, true);

    return () => {
      CHANGE_EVENTS.forEach((type) => content.removeEventListener(type, startDraftOnChange, true));
      CLIPBOARD_EVENTS.forEach((type) =>
        content.removeEventListener(type, startDraftOnClipboardEdit, true),
      );
      ACTIVATION_EVENTS.forEach((type) =>
        content.removeEventListener(type, startDraftOnEditingControl, true),
      );
      content.removeEventListener("keydown", startDraftOnEditingKey, true);
    };
  }, [courseId, isDraftRequired]);

  return (
    <div
      ref={contentRef}
      data-testid={isDraftRequired ? COURSE_VERSION_HANDLES.LOCKED_CONTENT : undefined}
      className="h-full"
    >
      {children}
    </div>
  );
};
