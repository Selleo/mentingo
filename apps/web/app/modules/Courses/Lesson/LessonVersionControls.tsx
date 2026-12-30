import { useNavigate } from "@remix-run/react";
import { PERMISSIONS } from "@repo/shared";
import { WandSparkles } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";

import { courseDraftChangesQueryOptions } from "~/api/queries/admin/useCourseDraftChanges";
import { useLumaConfigured } from "~/api/queries/useLumaConfigured";
import { queryClient } from "~/api/queryClient";
import { forgetEditedLessons } from "~/api/utils/lessonAuthoring";
import { Button } from "~/components/ui/button";
import { usePermissions } from "~/hooks/usePermissions";
import { CourseVersionBar } from "~/modules/Admin/EditCourse/components/CourseVersion/CourseVersionBar";
import { useCourseAccessProvider } from "~/modules/Courses/context/CourseAccessProvider";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { canEditLessons } from "./canEditLessons";
import { useOptionalLessonEditor } from "./LessonEditorContext";

type LessonVersionControlsProps = {
  courseId: string;
  lessonId: string;
};

/** Publishes or discards the draft being edited and opens the AI course editor. */
export function LessonVersionControls(props: LessonVersionControlsProps) {
  const { course, isAdminExperience } = useCourseAccessProvider();

  if (!canEditLessons(course, isAdminExperience)) return null;

  return <VersionControls {...props} />;
}

function VersionControls({ courseId, lessonId }: LessonVersionControlsProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { course } = useCourseAccessProvider();
  const editor = useOptionalLessonEditor();
  const { data: luma } = useLumaConfigured();
  const { hasAccess: canUseCourseAuthoring } = usePermissions({
    all: [PERMISSIONS.COURSE_AI_GENERATION],
  });
  const lessonCopies = useRef<{ draft?: string | null; published?: string | null }>({});

  const saveEdits = async () => (await (editor?.actions ?? editor?.quizActions)?.flush()) ?? true;

  // Once the draft is gone nothing links its lessons to the published ones.
  const rememberLessonCopies = async () => {
    const changes = await queryClient
      .fetchQuery(courseDraftChangesQueryOptions(course.id))
      .catch(() => null);
    const copies = changes?.data.lessons.find(
      (lesson) => lesson.draftLessonId === lessonId || lesson.publishedLessonId === lessonId,
    );
    lessonCopies.current = { draft: copies?.draftLessonId, published: copies?.publishedLessonId };
  };

  const prepareToPublish = async () => {
    if (!(await saveEdits())) return false;
    await rememberLessonCopies();
    return true;
  };

  const prepareToDiscard = async () => {
    await saveEdits();
    await rememberLessonCopies();
  };

  const reopenLesson = (target?: string | null) => {
    forgetEditedLessons();
    editor?.restartSession();
    if (target === lessonId) return;
    navigate(target ? `/course/${courseId}/lesson/${target}` : `/course/${courseId}`, {
      replace: true,
    });
  };

  const openAiEditor = async () => {
    if (!(await saveEdits())) return;
    navigate(`/admin/beta-courses/${course.id}/authoring?language=${course.baseLanguage}`);
  };

  return (
    <CourseVersionBar
      courseId={course.id}
      disabled={editor?.formBusy}
      onBeforePublish={prepareToPublish}
      onBeforeDiscard={prepareToDiscard}
      // A new version keeps the draft's lesson IDs. A wording fix removes the draft.
      onPublished={({ isNewVersion }) =>
        reopenLesson(isNewVersion ? lessonCopies.current.draft : lessonCopies.current.published)
      }
      onDiscarded={() => reopenLesson(lessonCopies.current.published)}
      actions={
        luma?.courseGenerationEnabled &&
        canUseCourseAuthoring && (
          <Button
            type="button"
            variant="outline"
            className="gap-2"
            data-testid={LEARNING_HANDLES.EDIT_WITH_AI}
            onClick={openAiEditor}
          >
            <WandSparkles aria-hidden className="size-4" />
            {t("courseAuthoring.openWorkspace")}
          </Button>
        )
      }
    />
  );
}
