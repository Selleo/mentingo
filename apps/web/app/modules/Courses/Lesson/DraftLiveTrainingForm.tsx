import { Link } from "@remix-run/react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Form } from "~/components/ui/form";
import { TooltipProvider } from "~/components/ui/tooltip";
import { LIVE_TRAINING_LESSON_FORM_MODES } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/LiveTrainingLessonForm/liveTrainingLessonForm.types";
import { ScheduledLiveTrainingList } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/LiveTrainingLessonForm/ScheduledLiveTrainingList";
import { useLiveTrainingLessonForm } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/LiveTrainingLessonForm/useLiveTrainingLessonForm";
import { LiveTrainingFormFields } from "~/modules/LiveTraining/components/LiveTrainingFormFields";

import { DraftFormCard } from "./LessonDraftForms";
import { LessonForm, type LessonFormProps, useLessonForm } from "./LessonForm";

export function DraftLiveTrainingForm(props: LessonFormProps) {
  const { t } = useTranslation();
  const session = useLessonForm(props);
  const { lesson, chapter, language } = props.target;
  const training = useLiveTrainingLessonForm({
    chapterToEdit: chapter,
    language,
    lessonToEdit: lesson,
    setContentTypeToDisplay: session.close,
    commit: session.commit,
  });
  const { form, formMode, updateFormMode, canCreateLiveTraining, liveTrainingFormError } = training;
  const linked = Boolean(lesson && training.currentLanguageHasLiveTraining);
  const linking = formMode === LIVE_TRAINING_LESSON_FORM_MODES.LINK_EXISTING;
  return (
    <Form {...form}>
      <LessonForm
        session={session}
        kicker={props.kicker}
        submit={form.handleSubmit(lesson ? training.onSubmitEdit : training.onSubmit)}
      >
        <DraftFormCard>
          <TooltipProvider delayDuration={0}>
            {linked && (
              <>
                <p className="text-mds-body text-mds-text-secondary">
                  {t("adminCourseView.curriculum.lesson.liveTraining.linkedDescription")}
                </p>
                {lesson?.liveTrainingId && (
                  <Button asChild type="button" variant="outline" size="sm" className="w-fit">
                    <Link to={`/live-training/${lesson.liveTrainingId}`}>
                      {t("adminCourseView.curriculum.lesson.liveTraining.openLiveTraining")}
                    </Link>
                  </Button>
                )}
              </>
            )}
            {!linked && (
              <>
                {linking ? (
                  <ScheduledLiveTrainingList
                    error={liveTrainingFormError}
                    isLoading={training.isLoadingScheduledLiveTrainings}
                    liveTrainings={training.scheduledLiveTrainings}
                    selectedLiveTrainingId={training.selectedLiveTrainingId}
                    onSelect={training.setSelectedLiveTrainingId}
                  />
                ) : (
                  <>
                    <LiveTrainingFormFields
                      errors={training.liveTrainingFormFieldErrors}
                      formState={training.liveTrainingFormState}
                      onFormStateChange={training.updateLiveTrainingFormState}
                      idPrefix="draft-lesson-live-training"
                      fieldSize="sm"
                      portalledDatePicker
                      isOnlineDeliveryAvailable={training.isOnlineDeliveryAvailable}
                    />
                    {liveTrainingFormError && (
                      <p role="alert" className="text-destructive">
                        {liveTrainingFormError}
                      </p>
                    )}
                  </>
                )}
                {canCreateLiveTraining && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-fit"
                    onClick={() =>
                      updateFormMode(
                        linking
                          ? LIVE_TRAINING_LESSON_FORM_MODES.CREATE_NEW
                          : LIVE_TRAINING_LESSON_FORM_MODES.LINK_EXISTING,
                      )
                    }
                  >
                    {t(
                      linking
                        ? "adminCourseView.curriculum.lesson.liveTraining.createNewTab"
                        : "adminCourseView.curriculum.lesson.liveTraining.linkExistingTab",
                    )}
                  </Button>
                )}
              </>
            )}
          </TooltipProvider>
        </DraftFormCard>
      </LessonForm>
    </Form>
  );
}
