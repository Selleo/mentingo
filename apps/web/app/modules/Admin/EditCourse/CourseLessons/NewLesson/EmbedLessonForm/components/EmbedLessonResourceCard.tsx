import { useTranslation } from "react-i18next";

import { FormCheckbox } from "~/components/Form/FormCheckbox";
import { FormTextField } from "~/components/Form/FormTextField";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

import { EMBED_LESSON_FORM_HANDLES } from "../../../../../../../../e2e/data/curriculum/handles";

import type { EmbedLessonFormValues } from "../schemas/embedLessonForm.schema";
import type { UseFormReturn } from "react-hook-form";
import type { FieldSize } from "~/components/ui/input";

interface EmbedLessonResourceCardProps {
  form: UseFormReturn<EmbedLessonFormValues>;
  resourceIndex: number;
  hasError: boolean;
  fieldSize?: FieldSize;
}

export const EmbedLessonResourceCard = ({
  form,
  hasError,
  resourceIndex,
  fieldSize = "default",
}: EmbedLessonResourceCardProps) => {
  const { t } = useTranslation();

  const handleRemoveResource = () => {
    const currentResources = form.getValues("resources") || [];
    const updatedResources = currentResources.filter((_, i: number) => i !== resourceIndex);
    form.setValue("resources", updatedResources, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  return (
    <div
      data-testid={EMBED_LESSON_FORM_HANDLES.resourceCard(resourceIndex)}
      className={cn("flex flex-col gap-y-4 rounded-xl border p-4 transition-all duration-300", {
        "border-red-500": hasError,
      })}
    >
      <FormTextField
        data-testid={EMBED_LESSON_FORM_HANDLES.resourceUrlInput(resourceIndex)}
        className="grow"
        name={`resources.${resourceIndex}.fileUrl`}
        fieldSize={fieldSize}
        control={form.control}
        label={t("adminCourseView.curriculum.lesson.field.sourceUrl")}
        placeholder={t("adminCourseView.curriculum.lesson.placeholder.sourceUrl")}
        required
      />
      <FormCheckbox
        name={`resources.${resourceIndex}.allowFullscreen`}
        control={form.control}
        label={t("adminCourseView.curriculum.lesson.placeholder.allowFullscreen")}
        testId={EMBED_LESSON_FORM_HANDLES.resourceFullscreenCheckbox(resourceIndex)}
      />
      <Button
        data-testid={EMBED_LESSON_FORM_HANDLES.removeResourceButton(resourceIndex)}
        type="button"
        onClick={handleRemoveResource}
        variant="destructive-outline"
        className="mt-2 w-fit"
      >
        {t("adminCourseView.curriculum.lesson.button.removeResource")}
      </Button>
    </div>
  );
};
