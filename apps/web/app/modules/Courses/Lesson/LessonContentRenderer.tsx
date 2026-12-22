import { memo, useEffect, useState } from "react";
import { match } from "ts-pattern";

import Viewer from "~/components/RichText/Viever";
import { RICH_TEXT_VIEWER_VARIANT } from "~/components/RichText/viewerTypes";
import { useOptionalCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";

import AiMentorLesson from "./AiMentorLesson/AiMentorLesson";
import { EmbedLesson } from "./EmbedLesson/EmbedLesson";
import { LessonBlockInserter } from "./LessonBlockInserter";
import { useOptionalLessonEditor } from "./LessonEditorContext";
import { LiveTrainingLesson } from "./LiveTrainingLesson/LiveTrainingLesson";
import { Quiz } from "./Quiz";
import { ScormLesson } from "./ScormLesson/ScormLesson";

import type { SupportedLanguages } from "@repo/shared";
import type { Editor } from "@tiptap/react";
import type { CurrentUserResponse, GetLessonByIdResponse } from "~/api/generated-api";
import type { VideoCoverageSnapshotChange } from "~/components/VideoPlayer/videoCoverage.types";
import type { LessonPreviewUser } from "~/modules/Courses/Lesson/types";

// Lesson redesign typography for text lessons: design system fonts and colours (body text in
// text-body, bold and headings in text), text blocks capped at 760px. Headings step down the design
// system scale, below the lesson title (mds-h2): H1 mds-h3, H2 mds-h4, H3 mds-h5, H4 body.
export const LESSON_PROSE_CLASS_NAME = [
  "[&_.prose]:font-mds-text",
  "[&_.prose]:[--tw-prose-body:var(--mds-color-text-body)]",
  "[&_.prose]:[--tw-prose-bullets:var(--mds-color-text-body)]",
  "[&_.prose]:[--tw-prose-counters:var(--mds-color-text-body)]",
  "[&_.prose]:[--tw-prose-bold:var(--mds-color-text)]",
  "[&_.prose]:[--tw-prose-headings:var(--mds-color-text)]",
  "[&_.prose_:is(h1,h2,h3,h4,h5,h6)]:font-mds-text",
  "[&_.prose_:is(h1,h2,h3,h4,h5,h6)]:font-semibold",
  "[&_.prose_h1]:text-mds-h3",
  "[&_.prose_h2]:text-mds-h4",
  "[&_.prose_h3]:text-mds-h5",
  "[&_.prose_:is(h4,h5,h6)]:text-mds-body",
  "[&_.prose>:is(p,ul,ol,h1,h2,h3,h4,h5,h6,blockquote)]:max-w-[760px]",
].join(" ");

type LessonContentRendererProps = {
  lesson: GetLessonByIdResponse["data"];
  user: CurrentUserResponse["data"] | undefined;
  previewUser?: LessonPreviewUser;
  hideControls?: boolean;
  lessonLoading: boolean;
  onVideoEnded?: (index: number | null) => void;
  videoCoverageTracking?: {
    enabled: boolean;
    showCoverageMarkers?: boolean;
    lessonId: string;
    language: SupportedLanguages;
    onSnapshotChange?: (change: VideoCoverageSnapshotChange) => void;
    onVideoActivated?: (resourceEntityId: string) => void;
  };
  audioCoverageTracking?: {
    enabled: boolean;
    showCoverageMarkers?: boolean;
    lessonId: string;
    learningStateId?: string | null;
    language: SupportedLanguages;
    onSnapshotChange?: (change: VideoCoverageSnapshotChange) => void;
    onAudioActivated?: (resourceEntityId: string) => void;
  };
};

export const LessonContentRenderer = memo(
  ({
    lesson,
    user,
    previewUser,
    hideControls = false,
    lessonLoading,
    onVideoEnded,
    videoCoverageTracking,
    audioCoverageTracking,
  }: LessonContentRendererProps) => {
    const courseExperience = useOptionalCourseAccessProvider();
    const isPreviewMode = Boolean(courseExperience?.isPreviewMode);
    // Course editors outside learning mode can click text to change it and add blocks (UI mock).
    const isEditingLesson = Boolean(courseExperience?.isAdminExperience) && !hideControls;
    const [lessonEditor, setLessonEditor] = useState<Editor | null>(null);
    const sharedLessonEditor = useOptionalLessonEditor();
    const setSharedEditor = sharedLessonEditor?.setEditor;

    // The AI panel in the side column works on this lesson's text while it is being edited.
    useEffect(() => {
      if (!setSharedEditor) return;
      setSharedEditor(isEditingLesson ? lessonEditor : null);
      return () => setSharedEditor(null);
    }, [setSharedEditor, isEditingLesson, lessonEditor]);
    const isGuestScormPreview = lesson.type === "scorm" && !user;
    const isRestrictedPreviewActivity =
      isPreviewMode && (lesson.type === "live_training" || isGuestScormPreview);

    if (isRestrictedPreviewActivity) {
      return (
        <Viewer variant={RICH_TEXT_VIEWER_VARIANT.CONTENT} content={lesson.description ?? ""} />
      );
    }

    return match(lesson.type)
      .with("content", () => (
        <LessonBlockInserter enabled={isEditingLesson} editor={lessonEditor}>
          <Viewer
            variant={RICH_TEXT_VIEWER_VARIANT.CONTENT}
            className={LESSON_PROSE_CLASS_NAME}
            editable={isEditingLesson}
            onEditorReady={setLessonEditor}
            content={lesson?.description ?? ""}
            onVideoEnded={onVideoEnded}
            videoTitle={lesson.title}
            videoCoverageTracking={videoCoverageTracking}
            audioCoverageTracking={audioCoverageTracking}
          />
        </LessonBlockInserter>
      ))
      .with("quiz", () => (
        <Quiz
          key={`${lesson.id}:${lesson.learningStateId ?? "current"}`}
          lesson={lesson}
          userId={user?.id || ""}
        />
      ))
      .with("ai_mentor", () => (
        <AiMentorLesson
          lesson={lesson}
          lessonLoading={lessonLoading}
          previewUser={previewUser}
          hideControls={hideControls}
        />
      ))
      .with("embed", () => (
        <EmbedLesson lessonResources={lesson.lessonResources ?? []} lesson={lesson} />
      ))
      .with("scorm", () => (
        <ScormLesson
          lessonId={lesson.id}
          learningStateId={lesson.learningStateId}
          isPreview={isPreviewMode}
        />
      ))
      .with("live_training", () => <LiveTrainingLesson lesson={lesson} />)
      .otherwise(() => null);
  },
);

LessonContentRenderer.displayName = "LessonContentRenderer";
