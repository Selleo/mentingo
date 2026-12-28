import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";
import { lessonPrototypeEnabled } from "~/modules/Courses/Lesson/lessonPrototype";

import { canEditLessons } from "./canEditLessons";
import { LessonAiPanel } from "./LessonAiPanel";
import { useOptionalLessonEditor } from "./LessonEditorContext";
import { LessonQuizAiPanel } from "./LessonQuizAiPanel";
import { LessonSidebar } from "./LessonSidebar";

import type { GetCourseResponse } from "~/api/generated-api";

type LessonSideColumnProps = {
  course: GetCourseResponse["data"];
  lessonId: string;
  /** A new, unsaved quiz is open (edit mode mock): it gets the quiz AI panel too. */
  isDraftQuiz?: boolean;
};

const PANEL_CLASS_NAME = "max-lg:h-[28rem] lg:min-h-0 lg:flex-1";

// The lesson page's side column. In edit mode it holds the table of contents on top (as tall as it
// needs, at most 40%) and the AI panel below in the rest of the height: beside a lesson's text the
// working one, beside a quiz a mock. Each scrolls on its own. Beside the lesson (lg and up) the
// column has a fixed height: the screen below the top bar, with the same space above and below, so
// the AI panel's message field is always in view.
export function LessonSideColumn({ course, lessonId, isDraftQuiz = false }: LessonSideColumnProps) {
  const editor = useOptionalLessonEditor()?.editor;
  const { isAdminExperience } = useCourseAccessProvider();
  const isQuiz =
    isDraftQuiz ||
    course.chapters.some((chapter) =>
      chapter.lessons.some((lesson) => lesson.id === lessonId && lesson.type === "quiz"),
    );
  const showQuizPanel = !editor && isQuiz && isAdminExperience;

  if (!lessonPrototypeEnabled || (!editor && !showQuizPanel))
    return (
      <LessonSidebar
        course={course}
        lessonId={lessonId}
        collapsible={canEditLessons(course, isAdminExperience)}
      />
    );

  return (
    <div className="flex flex-col gap-mds-16 lg:sticky lg:top-[calc(var(--top-bar-height)+var(--mds-space-16))] lg:h-[calc(100dvh-var(--top-bar-height)-var(--mds-space-32))]">
      {/* The table of contents takes only the room it needs, at most 40%; AI gets the rest. */}
      <div className="flex min-h-0 shrink-0 flex-col lg:max-h-[40%]">
        <LessonSidebar course={course} lessonId={lessonId} fillHeight collapsible />
      </div>
      {editor ? (
        <LessonAiPanel editor={editor} className={PANEL_CLASS_NAME} />
      ) : (
        <LessonQuizAiPanel className={PANEL_CLASS_NAME} />
      )}
    </div>
  );
}
