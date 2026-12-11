import { useLayoutEffect, useRef, useState } from "react";

import { LessonAiPanel } from "./LessonAiPanel";
import { useOptionalLessonEditor } from "./LessonEditorContext";
import { LessonSidebar } from "./LessonSidebar";

import type { Editor } from "@tiptap/react";
import type { GetCourseResponse } from "~/api/generated-api";

type LessonSideColumnProps = {
  course: GetCourseResponse["data"];
  lessonId: string;
};

// Space (px) kept free below the column, at the bottom of the screen.
const BOTTOM_SPACE = 16;
// The column sits beside the lesson from the lg breakpoint; below it, it follows the lesson.
const SIDE_BY_SIDE_QUERY = "(min-width: 1024px)";

/**
 * Height that fits the column on screen from where it starts, so the AI panel's message field is
 * always in view: lower while the page top (the edit mode banner) is still on screen, and the full
 * height once the column sticks below the top bar.
 */
const useHeightToScreenBottom = () => {
  const columnRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    const column = columnRef.current;
    if (!column) return;

    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const nextHeight = window.matchMedia(SIDE_BY_SIDE_QUERY).matches
          ? Math.round(window.innerHeight - column.getBoundingClientRect().top - BOTTOM_SPACE)
          : undefined;
        setHeight((current) => (current === nextHeight ? current : nextHeight));
      });
    };

    measure();
    // The lesson page scrolls inside a container, so listen for scrolling anywhere.
    document.addEventListener("scroll", measure, { capture: true, passive: true });
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", measure, { capture: true });
      window.removeEventListener("resize", measure);
    };
  }, []);

  return { columnRef, height };
};

// The lesson page's side column. While a lesson's text is being edited it holds the table of
// contents on top (as tall as it needs, at most 40%) and the AI panel below in the rest of the
// height; each scrolls on its own.
export function LessonSideColumn({ course, lessonId }: LessonSideColumnProps) {
  const editor = useOptionalLessonEditor()?.editor;

  if (!editor) return <LessonSidebar course={course} lessonId={lessonId} />;

  return <SplitSideColumn course={course} lessonId={lessonId} editor={editor} />;
}

function SplitSideColumn({ course, lessonId, editor }: LessonSideColumnProps & { editor: Editor }) {
  const { columnRef, height } = useHeightToScreenBottom();

  return (
    <div
      ref={columnRef}
      className="flex flex-col gap-mds-16 lg:sticky lg:top-[calc(var(--top-bar-height)+var(--mds-space-16))]"
      style={{ height }}
    >
      {/* The table of contents takes only the room it needs, at most 40%; AI gets the rest. */}
      <div className="flex min-h-0 shrink-0 flex-col lg:max-h-[40%]">
        <LessonSidebar course={course} lessonId={lessonId} fillHeight />
      </div>
      <LessonAiPanel editor={editor} className="max-lg:h-[28rem] lg:min-h-0 lg:flex-1" />
    </div>
  );
}
