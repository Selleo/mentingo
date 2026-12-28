import { ASSESSMENT_FEEDBACK_MODES, ASSESSMENT_ORDER_MODES } from "@repo/shared";
import { Settings2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Form } from "~/components/ui/form";
import { TooltipProvider } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import QuizSettingsSection from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/components/QuizSettingsSection";
import {
  defaultQuizFeedbackRanges,
  defaultQuizLessonValues,
} from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/defaults/defaultQuizLessonValues";

import { LESSON_PROTOTYPE_HANDLES } from "../../../../e2e/data/learning/handles";

import type { QuizLessonFormValues } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/validators/quizLessonFormSchema";

// The design system's small field (Input fieldSize="sm", SelectTrigger size="sm") for the course
// editor's quiz fields shown in the dialog. The time field keeps its left padding for its icon.
const SMALL_FIELDS_CLASS_NAME = cn(
  "[&_input:not([type=checkbox])]:!h-mds-button-height-small [&_input:not([type=checkbox])]:!rounded-mds-field-sm [&_input:not([type=checkbox])]:!py-0 [&_input:not([type=checkbox])]:!text-[length:var(--mds-text-body-sm-size)]",
  "[&_input:not([type=checkbox]):not([type=time])]:!px-mds-12",
  // The feedback range's remove button: a quiet icon button, as for questions, not a big outline.
  "[&_[data-testid$='-remove-button']]:!size-8 [&_[data-testid$='-remove-button']]:!rounded-mds-field-sm [&_[data-testid$='-remove-button']]:!border-transparent [&_[data-testid$='-remove-button']]:!bg-transparent [&_[data-testid$='-remove-button']]:!p-0 [&_[data-testid$='-remove-button']]:hover:!bg-error-50",
  "[&_button[role=combobox]]:!h-mds-button-height-small [&_button[role=combobox]]:!rounded-mds-field-sm [&_button[role=combobox]]:!px-mds-12 [&_button[role=combobox]]:!py-0 [&_button[role=combobox]]:!text-[length:var(--mds-text-body-sm-size)]",
);

type QuizSettingsBoxProps = {
  /** The quiz's saved settings; a new quiz starts from the course editor's defaults. */
  settings?: {
    thresholdScore?: number | null;
    attemptsLimit?: number | null;
    quizCooldownInHours?: number | null;
    timeLimitMinutes?: number | null;
  };
  questionsCount: number;
};

// Edit mode mock, under a quiz's title: what the quiz is set to in one line, and a button that opens
// the course editor's quiz settings in a dialog. Changes stay on this page; nothing is saved.
export function QuizSettingsBox({ settings, questionsCount }: QuizSettingsBoxProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [isAttemptsLimitEnabled, setIsAttemptsLimitEnabled] = useState(
    settings ? settings.attemptsLimit != null : false,
  );
  const form = useForm<QuizLessonFormValues>({
    defaultValues: {
      title: "",
      questions: [],
      thresholdScore: settings?.thresholdScore ?? defaultQuizLessonValues.thresholdScore,
      attemptsLimit: settings ? settings.attemptsLimit : null,
      quizCooldownInHours: settings ? settings.quizCooldownInHours : null,
      timeLimitMinutes: settings?.timeLimitMinutes ?? null,
      feedbackMode: ASSESSMENT_FEEDBACK_MODES.FULL,
      questionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
      answerOptionOrderMode: ASSESSMENT_ORDER_MODES.AUTHOR_ORDER,
      feedbackRanges: defaultQuizFeedbackRanges,
    },
  });
  const values = useWatch({ control: form.control });

  const handleAttemptsLimitChange = (checked: boolean) => {
    setIsAttemptsLimitEnabled(checked);
    if (!checked) {
      form.setValue("attemptsLimit", null);
      form.setValue("quizCooldownInHours", null);
    }
  };

  const summaryKey = "studentLessonView.editMode.quizSettings";
  const messagesCount = (values.feedbackRanges ?? []).filter((range) =>
    range?.message?.replace(/<[^>]*>/g, "").trim(),
  ).length;
  // The mode as chosen in the settings; "Score and messages" with none written gets a warning.
  const feedbackValue = match(values.feedbackMode)
    .with(ASSESSMENT_FEEDBACK_MODES.SCORE_ONLY, () => t(`${summaryKey}.feedbackScoreOnly`))
    .with(ASSESSMENT_FEEDBACK_MODES.NONE, () => t(`${summaryKey}.feedbackNone`))
    .otherwise(() => t(`${summaryKey}.feedbackFull`));
  const feedbackWarning =
    values.feedbackMode === ASSESSMENT_FEEDBACK_MODES.FULL && messagesCount === 0
      ? t(`${summaryKey}.noMessagesWarning`)
      : undefined;
  const summary = [
    {
      label: t(`${summaryKey}.thresholdLabel`),
      value: t(`${summaryKey}.threshold`, { value: values.thresholdScore ?? 0 }),
    },
    {
      label: t(`${summaryKey}.timeLabel`),
      value: values.timeLimitMinutes
        ? t(`${summaryKey}.timeLimit`, { minutes: values.timeLimitMinutes })
        : t(`${summaryKey}.noLimit`),
    },
    {
      label: t(`${summaryKey}.attemptsLabel`),
      value:
        isAttemptsLimitEnabled && values.attemptsLimit
          ? t(`${summaryKey}.attempts`, {
              count: values.attemptsLimit,
              hours: values.quizCooldownInHours ?? 0,
            })
          : t(`${summaryKey}.noLimit`),
    },
    {
      label: t(`${summaryKey}.orderLabel`),
      value:
        values.questionOrderMode === ASSESSMENT_ORDER_MODES.RANDOM
          ? t(`${summaryKey}.orderRandom`)
          : t(`${summaryKey}.orderAuthor`),
    },
    { label: t(`${summaryKey}.feedbackLabel`), value: feedbackValue },
  ];

  return (
    <div
      data-testid={LESSON_PROTOTYPE_HANDLES.QUIZ_SETTINGS}
      className="flex flex-col gap-mds-8 rounded-mds-card border border-primary-200 bg-mds-bg-surface px-mds-16 py-mds-12"
    >
      <div className="flex items-center justify-between gap-mds-8">
        <span className="flex items-center gap-mds-8 text-mds-body-sm font-semibold text-mds-text">
          <Settings2 aria-hidden="true" className="size-4 shrink-0 text-primary-700" />
          {t(`${summaryKey}.title`)}
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => setIsOpen(true)}>
          {t(`${summaryKey}.open`)}
        </Button>
      </div>
      {/* One short pill per setting; a missing piece is its own warning pill. */}
      <ul className="flex flex-wrap gap-mds-8">
        {summary.map(({ label, value }) => (
          <li
            key={label}
            className="flex items-center gap-mds-4 rounded-full bg-primary-50 px-mds-12 py-mds-4 text-[0.8125rem]"
          >
            <span className="text-primary-700/80">{label}</span>
            <span className="font-semibold text-primary-800">{value}</span>
          </li>
        ))}
        {feedbackWarning && (
          <li className="flex items-center gap-mds-4 rounded-full bg-warning-50 px-mds-12 py-mds-4 text-[0.8125rem] text-warning-700">
            <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
            {feedbackWarning}
          </li>
        )}
      </ul>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        {/* Small fields like the rest of the lesson page; the course editor keeps its own size. */}
        <DialogContent
          className={cn("max-h-[90dvh] max-w-2xl overflow-y-auto", SMALL_FIELDS_CLASS_NAME)}
        >
          <DialogHeader>
            <DialogTitle>{t(`${summaryKey}.title`)}</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <TooltipProvider delayDuration={0}>
              <QuizSettingsSection
                form={form}
                lessonToEdit={null}
                questionsCount={questionsCount}
                isAttemptsLimitEnabled={isAttemptsLimitEnabled}
                isStructureLocked={false}
                readOnly={false}
                onSwitchChange={handleAttemptsLimitChange}
                hideTitle
              />
            </TooltipProvider>
          </Form>
          {/* Stays at the bottom of the dialog while the fields scroll. */}
          <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 border-t border-mds-border bg-background px-6 py-4">
            <Button type="button" onClick={() => setIsOpen(false)}>
              {t(`${summaryKey}.done`)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
