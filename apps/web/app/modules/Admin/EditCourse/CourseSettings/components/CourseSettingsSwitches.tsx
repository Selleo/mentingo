import { COURSE_FEATURE, COURSE_TYPE, isCourseFeatureEnabledForCourseType } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { useUpdateCourseSettings } from "~/api/mutations/useUpdateCourseSettings";
import { useCourseSettings } from "~/api/queries/useCourseSettings";
import { Switch } from "~/components/ui/switch";
import { cn } from "~/lib/utils";

import { COURSE_SETTINGS_HANDLES } from "../../../../../../e2e/data/courses/handles";

import type { CourseFeature, CourseType } from "@repo/shared";

type Props = {
  courseId: string;
  courseType?: CourseType;
  /** `cards` frames each setting (edit course page); `rows` lists them as divided rows with the switch on the right (course page). */
  variant?: "cards" | "rows";
};

type CourseSettingsSwitch = {
  key: string;
  feature?: CourseFeature;
  label: string;
  description: string;
  isEnabled?: boolean;
  onToggle: (nextValue: boolean) => void;
  ariaLabel: string;
};

export const CourseSettingsSwitches = ({
  courseId,
  courseType = COURSE_TYPE.DEFAULT,
  variant = "cards",
}: Props) => {
  const { t } = useTranslation();
  const { data, isLoading } = useCourseSettings({ courseId });
  const { mutate: updateCourseSettings, isPending: isUpdatingCourseSettings } =
    useUpdateCourseSettings();

  const handleLessonSequenceToggle = (nextValue: boolean) => {
    if (!courseId) return;
    updateCourseSettings({ courseId, data: { lessonSequenceEnabled: nextValue } });
  };

  const handleQuizFeedbackToggle = (nextValue: boolean) => {
    if (!courseId) return;
    updateCourseSettings({ courseId, data: { quizFeedbackEnabled: nextValue } });
  };

  const handleVideoCompletionTrackingToggle = (nextValue: boolean) => {
    if (!courseId) return;
    updateCourseSettings({ courseId, data: { videoCompletionTrackingEnabled: nextValue } });
  };

  const handleAudioCompletionTrackingToggle = (nextValue: boolean) => {
    if (!courseId) return;
    updateCourseSettings({ courseId, data: { audioCompletionTrackingEnabled: nextValue } });
  };

  const isDisabled = isLoading || isUpdatingCourseSettings;
  const testIdBySettingKey: Record<string, string> = {
    repetitionEnabled: COURSE_SETTINGS_HANDLES.REPETITION_SWITCH,
    lessonSequenceEnabled: COURSE_SETTINGS_HANDLES.LESSON_SEQUENCE_SWITCH,
    quizFeedbackEnabled: COURSE_SETTINGS_HANDLES.QUIZ_FEEDBACK_SWITCH,
    videoCompletionTrackingEnabled: COURSE_SETTINGS_HANDLES.VIDEO_COMPLETION_TRACKING_SWITCH,
    audioCompletionTrackingEnabled: COURSE_SETTINGS_HANDLES.AUDIO_COMPLETION_TRACKING_SWITCH,
  };

  const settings: CourseSettingsSwitch[] = [
    {
      key: "lessonSequenceEnabled",
      feature: COURSE_FEATURE.LESSON_SEQUENCE_SETTING,
      label: t("adminCourseView.settings.other.enforceLessonSequence"),
      description: t("adminCourseView.settings.other.requireSequentialLessons"),
      isEnabled: data?.lessonSequenceEnabled,
      onToggle: handleLessonSequenceToggle,
      ariaLabel: t("adminCourseView.settings.other.enforceLessonSequence"),
    },
    {
      key: "quizFeedbackEnabled",
      feature: COURSE_FEATURE.QUIZ_FEEDBACK_SETTING,
      label: t("adminCourseView.settings.other.enableQuizFeedback"),
      description: t("adminCourseView.settings.other.enableQuizFeedbackDescription"),
      isEnabled: data?.quizFeedbackEnabled,
      onToggle: handleQuizFeedbackToggle,
      ariaLabel: t("adminCourseView.settings.other.enableQuizFeedback"),
    },
    {
      key: "videoCompletionTrackingEnabled",
      feature: COURSE_FEATURE.VIDEO_COMPLETION_TRACKING_SETTING,
      label: t("adminCourseView.settings.other.enableVideoCompletionTracking"),
      description: t("adminCourseView.settings.other.enableVideoCompletionTrackingDescription"),
      isEnabled: data?.videoCompletionTrackingEnabled,
      onToggle: handleVideoCompletionTrackingToggle,
      ariaLabel: t("adminCourseView.settings.other.enableVideoCompletionTracking"),
    },
    {
      key: "audioCompletionTrackingEnabled",
      feature: COURSE_FEATURE.AUDIO_COMPLETION_TRACKING_SETTING,
      label: t("adminCourseView.settings.other.enableAudioCompletionTracking"),
      description: t("adminCourseView.settings.other.enableAudioCompletionTrackingDescription"),
      isEnabled: data?.audioCompletionTrackingEnabled,
      onToggle: handleAudioCompletionTrackingToggle,
      ariaLabel: t("adminCourseView.settings.other.enableAudioCompletionTracking"),
    },
    {
      key: "repetitionEnabled",
      feature: undefined,
      label: t("courseRepetition.setting"),
      description: t("courseRepetition.settingDescription"),
      isEnabled: data?.repetitionEnabled ?? false,
      onToggle: (nextValue: boolean) =>
        updateCourseSettings({ courseId, data: { repetitionEnabled: nextValue } }),
      ariaLabel: t("courseRepetition.setting"),
    },
  ].filter(
    (setting) =>
      !setting.feature || isCourseFeatureEnabledForCourseType(courseType, setting.feature),
  );

  if (!settings.length) return null;

  const isRows = variant === "rows";

  return (
    <div
      className={cn("flex flex-col", { "gap-3": !isRows, "divide-y divide-mds-border": isRows })}
    >
      {settings.map((setting) => (
        <div
          key={setting.key}
          className={cn("flex gap-3", {
            "items-center rounded-lg border border-neutral-300 p-4": !isRows,
            "flex-row-reverse items-start justify-between gap-x-mds-16 py-mds-12": isRows,
          })}
        >
          <Switch
            size={isRows ? "sm" : "default"}
            data-testid={testIdBySettingKey[setting.key]}
            checked={setting.isEnabled}
            onCheckedChange={setting.onToggle}
            disabled={isDisabled}
            aria-label={setting.ariaLabel}
          />
          <div className={cn("flex min-w-0 flex-col", { "gap-1": !isRows, "gap-0.5": isRows })}>
            <p
              className={cn({
                "text-base font-semibold text-neutral-950": !isRows,
                "text-sm font-bold text-mds-text": isRows,
              })}
            >
              {setting.label}
            </p>
            <p
              className={cn({
                "text-sm text-neutral-800": !isRows,
                "text-xs text-mds-text-muted": isRows,
              })}
            >
              {setting.description}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
};
