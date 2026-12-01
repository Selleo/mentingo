import { COURSE_STATUSES, PERMISSIONS, RESOURCE_VISIBILITY } from "@repo/shared";
import { GraduationCap, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useUpdateContentLesson } from "~/api/mutations/admin/useUpdateContentLesson";
import { useToggleCourseStudentMode } from "~/api/mutations/useToggleCourseStudentMode";
import { useBetaCourseById } from "~/api/queries/admin/useBetaCourse";
import { ContentEditor } from "~/components/RichText/Editor";
import { Button } from "~/components/ui/button";
import { useToast } from "~/components/ui/use-toast";
import { RICH_TEXT_LESSON_ACCEPTED_FILE_TYPES } from "~/hooks/buildRichTextFileUploadHandler";
import { useLessonContentUpload } from "~/hooks/useLessonContentUpload";
import { usePermissions } from "~/hooks/usePermissions";
import LeaveConfirmationModal from "~/modules/Admin/components/LeaveConfirmationModal";
import { UnsavedChangesExitGuard } from "~/modules/Admin/components/UnsavedChangesExitGuard";
import { CourseLanguageSelector } from "~/modules/Admin/EditCourse/components/CourseLanguageSelector";
import { contentLessonFormSchema } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/ContentLessonForm/validators/useContentLessonFormSchema";
import { LessonType } from "~/modules/Admin/EditCourse/EditCourse.types";
import Loader from "~/modules/common/Loader/Loader";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { LESSON_EDIT_MODE_HANDLES } from "../../../../../e2e/data/learning/handles";

import { BlockInsertionOverlay } from "./BlockInsertionOverlay";
import { LessonChapterHeader } from "./LessonChapterHeader";

import type { SupportedLanguages } from "@repo/shared";
import type { GetCourseResponse, GetLessonByIdResponse } from "~/api/generated-api";

type InlineLessonEditorProps = {
  course: GetCourseResponse["data"];
  lesson: GetLessonByIdResponse["data"];
  chapterNumber?: number;
  chapterTitle?: string;
  onExit: () => void;
};

type LessonDraft = {
  /** Lesson and language the draft was loaded for. */
  key: string;
  title: string;
  description: string;
};

type PendingAction = { kind: "language"; language: SupportedLanguages } | { kind: "learningMode" };

/**
 * Edits the current content lesson in place: title and blocks are editable, "+" inserts new
 * blocks, and changes are saved explicitly for the selected content language.
 */
export function InlineLessonEditor({
  course,
  lesson,
  chapterNumber,
  chapterTitle,
  onExit,
}: InlineLessonEditorProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const uiLanguage = useLanguageStore((state) => state.language);

  const [editLanguage, setEditLanguage] = useState<SupportedLanguages>(() =>
    course.availableLocales.includes(uiLanguage) ? uiLanguage : course.baseLanguage,
  );
  const [draft, setDraft] = useState<LessonDraft | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const draftKey = `${lesson.id}:${editLanguage}`;

  // The learner lesson payload carries learner-specific markup, so edit the raw admin content.
  const { data: adminCourse, isLoading: isAdminCourseLoading } = useBetaCourseById(
    course.id,
    editLanguage,
  );
  const rawLesson = adminCourse?.chapters
    .flatMap((chapter) => chapter.lessons ?? [])
    .find((chapterLesson) => chapterLesson.id === lesson.id);

  useEffect(() => {
    if (!rawLesson || draft?.key === draftKey) return;

    setDraft({
      key: draftKey,
      title: rawLesson.title ?? "",
      description: rawLesson.description ?? "",
    });
    setIsDirty(false);
  }, [draft?.key, draftKey, rawLesson]);

  const { mutateAsync: updateContentLesson, isPending: isSaving } = useUpdateContentLesson();
  const { mutateAsync: toggleStudentMode, isPending: isTogglingLearningMode } =
    useToggleCourseStudentMode(course.id);
  const { hasAccess: hasLearningModePermission } = usePermissions({
    required: PERMISSIONS.LEARNING_MODE_USE,
  });
  const canEnterLearningMode = hasLearningModePermission && course.status !== COURSE_STATUSES.DRAFT;

  const { handleFileUpload, uploadDisplayModeDialog } = useLessonContentUpload({
    lessonId: lesson.id,
    language: editLanguage,
  });

  const updateDraft = (changes: Partial<Omit<LessonDraft, "key">>) => {
    setDraft((currentDraft) => currentDraft && { ...currentDraft, ...changes });
    setIsDirty(true);
  };

  const handleSave = async () => {
    if (!draft || isSaving) return;

    const validation = contentLessonFormSchema(t).safeParse({
      title: draft.title,
      description: draft.description,
      type: LessonType.CONTENT,
    });
    if (!validation.success) {
      toast({ description: validation.error.issues[0]?.message, variant: "destructive" });
      return;
    }

    try {
      await updateContentLesson({
        lessonId: lesson.id,
        data: {
          title: draft.title,
          description: draft.description,
          type: LessonType.CONTENT,
          language: editLanguage,
        },
      });
      setIsDirty(false);
    } catch {
      // The mutation shows the error toast; keep the unsaved draft.
    }
  };

  const switchLanguage = (language: SupportedLanguages) => {
    setEditLanguage(language);
    setDraft(null);
    setIsDirty(false);
  };

  const enterLearningMode = async () => {
    if (canEnterLearningMode) {
      try {
        await toggleStudentMode({ enabled: true });
      } catch {
        return;
      }
    }
    onExit();
  };

  const runPendingAction = (action: PendingAction) => {
    setPendingAction(null);
    if (action.kind === "language") {
      switchLanguage(action.language);
      return;
    }
    void enterLearningMode();
  };

  const requestAction = (action: PendingAction) => {
    if (isDirty) {
      setPendingAction(action);
      return;
    }
    runPendingAction(action);
  };

  const actions = (
    <>
      {course.availableLocales.length > 1 && (
        <div data-testid={LESSON_EDIT_MODE_HANDLES.LANGUAGE_SELECT}>
          <CourseLanguageSelector
            courseLanguage={editLanguage}
            course={{
              id: course.id,
              baseLanguage: course.baseLanguage,
              availableLocales: course.availableLocales,
            }}
            canAddLanguage={false}
            isAIConfigured={false}
            setOpenGenerateTranslationModal={() => undefined}
            onChange={(language) => {
              if (language !== editLanguage) requestAction({ kind: "language", language });
            }}
          />
        </div>
      )}
      <Button
        type="button"
        className="gap-2"
        disabled={!isDirty || isSaving || !draft}
        data-testid={LESSON_EDIT_MODE_HANDLES.SAVE_BUTTON}
        onClick={() => void handleSave()}
      >
        <Save className="size-4" aria-hidden />
        {t("studentLessonView.editMode.save")}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="gap-2"
        disabled={isTogglingLearningMode}
        data-testid={LESSON_EDIT_MODE_HANDLES.LEARNING_MODE_BUTTON}
        onClick={() => requestAction({ kind: "learningMode" })}
      >
        <GraduationCap className="size-4" aria-hidden />
        {t("studentLessonView.editMode.learningMode")}
      </Button>
    </>
  );

  return (
    <>
      <LessonChapterHeader
        chapterNumber={chapterNumber}
        chapterTitle={chapterTitle}
        actions={actions}
      />

      <div className="flex h-auto w-full min-w-0 flex-col items-center py-6 sm:py-10">
        <div className="flex h-auto w-full min-w-0 max-w-full flex-col gap-4 px-6 sm:px-10 3xl:max-w-[1024px] 3xl:px-8">
          {draft ? (
            <>
              <input
                aria-label={t("studentLessonView.editMode.titleLabel")}
                data-testid={LESSON_EDIT_MODE_HANDLES.TITLE_INPUT}
                value={draft.title}
                onChange={(event) => updateDraft({ title: event.target.value })}
                className="h4 w-full rounded-md border border-transparent bg-transparent px-1 text-neutral-950 hover:border-neutral-200 focus:border-primary-500 focus:outline-none"
              />
              <div data-testid={LESSON_EDIT_MODE_HANDLES.EDITOR}>
                <ContentEditor
                  key={draft.key}
                  id={`inline-lesson-editor-${lesson.id}`}
                  ariaLabel={t("studentLessonView.editMode.contentLabel")}
                  content={draft.description}
                  onChange={(description) => updateDraft({ description })}
                  hideToolbar
                  allowFiles
                  lessonId={lesson.id}
                  acceptedFileTypes={RICH_TEXT_LESSON_ACCEPTED_FILE_TYPES}
                  onUpload={handleFileUpload}
                  onCtrlSave={() => void handleSave()}
                  parentClassName="overflow-visible border-dashed border-neutral-200"
                  renderOverlay={(editor) => (
                    <BlockInsertionOverlay
                      editor={editor}
                      onUploadVideo={(file, position) =>
                        void handleFileUpload(file, editor, RESOURCE_VISIBILITY.PUBLIC, position)
                      }
                    />
                  )}
                />
              </div>
            </>
          ) : (
            <div className="flex justify-center py-10">
              {isAdminCourseLoading ? (
                <Loader />
              ) : (
                <p className="body-base text-neutral-700">
                  {t("studentLessonView.editMode.loadFailed")}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {uploadDisplayModeDialog}
      <LeaveConfirmationModal
        open={pendingAction !== null}
        onCancel={() => setPendingAction(null)}
        onDiscard={() => pendingAction && runPendingAction(pendingAction)}
      />
      <UnsavedChangesExitGuard
        enabled={isDirty}
        dialogTitle={t("adminCourseView.curriculum.lesson.other.leaveContentHeader")}
        message={t("adminCourseView.curriculum.lesson.other.leaveContentBody")}
        cancelLabel={t("adminCourseView.curriculum.lesson.other.leaveContentCancel")}
        leaveLabel={t("adminCourseView.curriculum.lesson.other.leaveContentDiscard")}
      />
    </>
  );
}
