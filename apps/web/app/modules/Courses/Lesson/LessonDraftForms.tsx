import {
  AI_MENTOR_TTS_PRESET,
  AI_MENTOR_VOICE_MODE,
  LIVE_TRAINING_DELIVERY_TYPES,
} from "@repo/shared";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { Form } from "~/components/ui/form";
import { Label } from "~/components/ui/label";
import { TooltipProvider } from "~/components/ui/tooltip";
import { AiJudgeConfigurationCard } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/AiJudge/AiJudgeConfigurationCard";
import { AiMentorConfigurationCard } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/AiMentorConfiguration/AiMentorConfigurationCard";
import { AiMentorIdentityFields } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/components/AiMentorIdentityFields";
import { AiMentorScenarioFields } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/components/AiMentorScenarioFields";
import { AiMentorScenarioTemplateSelect } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/components/AiMentorScenarioTemplateSelect";
import { AiMentorVoiceConfigurationFields } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/components/AiMentorVoiceConfigurationFields";
import {
  AI_MENTOR_SCENARIO_TEMPLATES,
  buildAiMentorScenarioTemplateDraft,
} from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/utils/AiMentorScenarioTemplate.helpers";
import { EmbedLessonResourceCard } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/EmbedLessonForm/components/EmbedLessonResourceCard";
import { ScormPackageUploadField } from "~/modules/Admin/Scorm/components/ScormPackageUploadField";
import { buildInitialCalendarCreateLiveTrainingFormState } from "~/modules/Calendar/components/calendarCreateLiveTraining.utils";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { LiveTrainingFormFields } from "~/modules/LiveTraining/components/LiveTrainingFormFields";

import type { ReactNode } from "react";
import type { AiJudgeConfigurationDraft } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/AiJudge/aiJudgeConfiguration.types";
import type { AiMentorConfigurationDraft } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/AiMentorConfiguration/aiMentorConfiguration.types";
import type { AiMentorScenarioTemplate } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/utils/AiMentorScenarioTemplate.helpers";
import type { AiMentorLessonFormValues } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/AiMentorLessonForm/validators/useAiMentorLessonFormSchema";
import type { EmbedLessonFormValues } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/EmbedLessonForm/schemas/embedLessonForm.schema";
import type {
  LiveTrainingFormFieldUpdater,
  LiveTrainingFormState,
} from "~/modules/LiveTraining/liveTrainingForm.types";

// Edit mode mock for a new lesson: below its in-place title, the same fields as the course editor's
// form for that lesson type, in a white card. Local form state only; nothing is saved.

function DraftFormCard({ children }: { children: ReactNode }) {
  return (
    <Card className="border-mds-border bg-mds-bg-surface shadow-none">
      {/* Tooltip "i" icons at 16px: the course editor's fields draw them at 20-24px. */}
      {/* One gap between sections: the course editor's fields bring their own bottom margins. */}
      <CardContent className="flex flex-col gap-y-6 p-8 [&>*]:!m-0 [&_span[data-state]>svg]:!h-4 [&_span[data-state]>svg]:!w-4">
        {children}
      </CardContent>
    </Card>
  );
}

export function DraftAiMentorForm() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const form = useForm<AiMentorLessonFormValues>({
    defaultValues: {
      title: "",
      description: "",
      name: "",
      voiceMode: AI_MENTOR_VOICE_MODE.PRESET,
      ttsPreset: AI_MENTOR_TTS_PRESET.MALE,
    },
  });
  const [mentorConfiguration, setMentorConfiguration] = useState<AiMentorConfigurationDraft>();
  const [judgeConfiguration, setJudgeConfiguration] = useState<AiJudgeConfigurationDraft>();
  const [isMentorEditorOpen, setIsMentorEditorOpen] = useState(false);
  const [isJudgeEditorOpen, setIsJudgeEditorOpen] = useState(false);
  // The task description editor reads its content once; a template remounts it with the new text.
  const [descriptionKey, setDescriptionKey] = useState(0);

  const applyTemplate = (template: AiMentorScenarioTemplate) => {
    const draft = buildAiMentorScenarioTemplateDraft(template, t);
    form.setValue("description", draft.taskDescription);
    setDescriptionKey((key) => key + 1);
    setMentorConfiguration(draft.aiMentorConfiguration);
    setJudgeConfiguration(draft.aiJudgeConfiguration);
  };

  // "Create with AI" in the mock: the first scenario template stands in for what AI would write.
  const [mockTemplate] = AI_MENTOR_SCENARIO_TEMPLATES;
  const mockDraft = () => buildAiMentorScenarioTemplateDraft(mockTemplate, t);

  return (
    <DraftFormCard>
      <Form {...form}>
        <TooltipProvider delayDuration={0}>
          <AiMentorIdentityFields
            control={form.control}
            avatarPreview={null}
            canEditAvatar={false}
            onEditAvatar={() => undefined}
            onRemoveAvatar={() => undefined}
            hideTitle
          />
          <AiMentorScenarioFields key={descriptionKey} control={form.control} />
          <AiMentorScenarioTemplateSelect onSelect={applyTemplate} />
          <AiMentorVoiceConfigurationFields
            form={form}
            tooltipKey="adminCourseView.curriculum.lesson.other.voiceConfigElevenLabsTooltip"
            fieldSize="sm"
          />
          <AiMentorConfigurationCard
            value={mentorConfiguration}
            onSaveBaseConfiguration={setMentorConfiguration}
            onSaveTranslation={setMentorConfiguration}
            language={language}
            baseLanguage={language}
            isPersisted={false}
            onCreateWithAi={() => setMentorConfiguration(mockDraft().aiMentorConfiguration)}
            editorOpen={isMentorEditorOpen}
            onEditorOpenChange={setIsMentorEditorOpen}
          />
          <AiJudgeConfigurationCard
            value={judgeConfiguration}
            onSaveBaseConfiguration={setJudgeConfiguration}
            onSaveTranslation={setJudgeConfiguration}
            language={language}
            baseLanguage={language}
            isPersisted={false}
            isAiMentorConfigured={Boolean(mentorConfiguration)}
            onConfigureWithAi={() => setJudgeConfiguration(mockDraft().aiJudgeConfiguration)}
            editorOpen={isJudgeEditorOpen}
            onEditorOpenChange={setIsJudgeEditorOpen}
          />
        </TooltipProvider>
      </Form>
    </DraftFormCard>
  );
}

export function DraftEmbedForm() {
  const { t } = useTranslation();
  const form = useForm<EmbedLessonFormValues>({
    defaultValues: { title: "", resources: [{ fileUrl: "", allowFullscreen: false }] },
  });
  const resources = useWatch({ control: form.control, name: "resources" }) ?? [];

  return (
    <DraftFormCard>
      <Form {...form}>
        <div className="space-y-3">
          <Label>{t("adminCourseView.curriculum.other.resources")}</Label>
          {resources.map((_, resourceIndex) => (
            <EmbedLessonResourceCard
              key={resourceIndex}
              form={form}
              hasError={false}
              resourceIndex={resourceIndex}
              fieldSize="sm"
            />
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={() =>
            form.setValue("resources", [...resources, { fileUrl: "", allowFullscreen: false }])
          }
        >
          {t("adminCourseView.curriculum.lesson.button.addResource")}
        </Button>
      </Form>
    </DraftFormCard>
  );
}

export function DraftScormForm() {
  const { t } = useTranslation();
  const [selectedFile, setSelectedFile] = useState<File | undefined>();

  return (
    <DraftFormCard>
      <div className="flex flex-col gap-y-2">
        <Label className="body-base-md">{t("adminScorm.lesson.packageSection")}</Label>
        <ScormPackageUploadField
          file={selectedFile}
          importNotice={t("adminScorm.lesson.importNotice")}
          onChange={setSelectedFile}
          onClear={() => setSelectedFile(undefined)}
        />
      </div>
    </DraftFormCard>
  );
}

export function DraftLiveTrainingForm() {
  const [formState, setFormState] = useState<LiveTrainingFormState>(() =>
    buildInitialCalendarCreateLiveTrainingFormState(null, LIVE_TRAINING_DELIVERY_TYPES.OFFLINE),
  );
  const updateFormState: LiveTrainingFormFieldUpdater = (key, value) =>
    setFormState((current) => ({ ...current, [key]: value }));

  return (
    <DraftFormCard>
      <TooltipProvider delayDuration={0}>
        <LiveTrainingFormFields
          formState={formState}
          onFormStateChange={updateFormState}
          idPrefix="draft-lesson-live-training"
          fieldSize="sm"
          portalledDatePicker
        />
      </TooltipProvider>
    </DraftFormCard>
  );
}
