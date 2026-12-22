import { closestCenter, DndContext, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useEffect, useRef } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useUpdateRegistrationForm } from "~/api/mutations/admin/useUpdateRegistrationForm";
import { useAdminRegistrationForm } from "~/api/queries/admin/useAdminRegistrationForm";
import { Button } from "~/components/ui/button";
import { useToast } from "~/components/ui/use-toast";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import {
  buildUpdateRegistrationFormBody,
  createEmptyField,
  registrationFormSchema,
} from "./registration-form-builder/registrationFormBuilder.utils";
import { RegistrationFormBuilderField } from "./registration-form-builder/RegistrationFormBuilderField";
import { SortableFieldCard } from "./registration-form-builder/SortableFieldCard";

import type { RegistrationFormValues } from "./registration-form-builder/registrationFormBuilder.utils";
import type { DragEndEvent } from "@dnd-kit/core";

export function RegistrationFormBuilder() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const hydratedVersionRef = useRef<string | null>(null);
  const keepLocalFieldsOnHydrateRef = useRef(false);
  const { data: registrationForm, isLoading } = useAdminRegistrationForm();

  const {
    mutate: updateRegistrationForm,
    mutateAsync: updateRegistrationFormAsync,
    isPending,
  } = useUpdateRegistrationForm();

  const {
    control,
    handleSubmit,
    getValues,
    reset,
    formState: { errors },
  } = useForm<RegistrationFormValues>({
    resolver: zodResolver(registrationFormSchema),
    defaultValues: {
      fields: [],
    },
  });

  const watchedFields = useWatch({
    control,
    name: "fields",
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
  );

  const { fields, append, remove } = useFieldArray({
    control,
    name: "fields",
    keyName: "fieldKey",
  });

  const checkboxRows = fields.map((field, index) => ({
    field,
    index,
    isArchived: watchedFields?.[index]?.archived ?? false,
    isRequired: watchedFields?.[index]?.required ?? false,
  }));

  const hasAnyLabelErrors = () => {
    if (!Array.isArray(errors.fields)) return false;

    return errors.fields.some((fieldError) =>
      Boolean(fieldError?.label?.en || fieldError?.label?.pl),
    );
  };

  const savedFields = registrationForm?.fields ?? [];

  const savedFieldsBody = JSON.stringify(buildUpdateRegistrationFormBody(savedFields));
  const currentFieldsBody = JSON.stringify(buildUpdateRegistrationFormBody(watchedFields ?? []));
  const isDirty = Boolean(registrationForm) && savedFieldsBody !== currentFieldsBody;

  const resetToSavedFields = () => {
    if (!registrationForm?.fields) return;

    keepLocalFieldsOnHydrateRef.current = false;
    reset({ fields: registrationForm.fields });
  };

  useEffect(() => {
    if (!registrationForm?.fields) return;

    const serializedFields = JSON.stringify(registrationForm.fields);

    if (hydratedVersionRef.current === serializedFields) return;

    hydratedVersionRef.current = serializedFields;

    if (keepLocalFieldsOnHydrateRef.current) {
      keepLocalFieldsOnHydrateRef.current = false;
      return;
    }

    reset({ fields: registrationForm.fields });
  }, [registrationForm?.fields, reset]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (!over || active.id === over.id || !watchedFields) return;

    const fromVisibleIndex = checkboxRows.findIndex(({ field }) => field.fieldKey === active.id);
    const toVisibleIndex = checkboxRows.findIndex(({ field }) => field.fieldKey === over.id);

    if (fromVisibleIndex === -1 || toVisibleIndex === -1) return;

    const fromIndex = checkboxRows[fromVisibleIndex]?.index;
    const toIndex = checkboxRows[toVisibleIndex]?.index;

    if (fromIndex === undefined || toIndex === undefined) return;

    reset({
      fields: arrayMove(watchedFields, fromIndex, toIndex).map((field, index) => ({
        ...field,
        displayOrder: index,
      })),
    });
  };

  const setLocalArchivedStatus = (fieldId: string, archived: boolean) =>
    reset({
      fields: getValues("fields").map((field) =>
        field.id === fieldId ? { ...field, archived } : field,
      ),
    });

  const saveArchivedStatus = async (index: number, archived: boolean) => {
    const fieldId = getValues("fields")[index]?.id;

    if (!fieldId) return;

    keepLocalFieldsOnHydrateRef.current = true;
    setLocalArchivedStatus(fieldId, archived);

    try {
      await updateRegistrationFormAsync(
        buildUpdateRegistrationFormBody(
          savedFields.map((field) => (field.id === fieldId ? { ...field, archived } : field)),
        ),
      );
    } catch {
      keepLocalFieldsOnHydrateRef.current = false;
      setLocalArchivedStatus(fieldId, !archived);
    }
  };

  const archiveField = (index: number) => saveArchivedStatus(index, true);

  const restoreField = (index: number) => saveArchivedStatus(index, false);

  const onSubmit = (values: RegistrationFormValues) => {
    keepLocalFieldsOnHydrateRef.current = false;
    updateRegistrationForm(buildUpdateRegistrationFormBody(values.fields));
  };

  const onInvalidSubmit = () => {
    toast({
      variant: "destructive",
      description: t(
        hasAnyLabelErrors()
          ? "registrationFormBuilder.validation.toastLabelRequired"
          : "registrationFormBuilder.validation.toastGeneric",
      ),
    });
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit, onInvalidSubmit)}
      onReset={(event) => {
        event.preventDefault();
        resetToSavedFields();
      }}
      data-testid={SETTINGS_PAGE_HANDLES.REGISTRATION_FORM_BUILDER_CARD}
    >
      <SettingsSection
        title={t("registrationFormBuilder.title")}
        description={t("registrationFormBuilder.description")}
        contentClassName="flex flex-col gap-mds-12"
        footer={
          <>
            <Button type="reset" variant="outline" disabled={!isDirty || isPending}>
              {t("common.button.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={!isDirty || isPending}
              data-testid={SETTINGS_PAGE_HANDLES.REGISTRATION_FORM_SAVE}
            >
              {t("settings.account.saveChanges")}
            </Button>
          </>
        }
      >
        {isLoading && (
          <div className="rounded-mds-field bg-mds-bg-page px-mds-16 py-mds-24 text-xs text-mds-text-muted">
            {t("registrationFormBuilder.loading")}
          </div>
        )}

        {!isLoading && checkboxRows.length === 0 && (
          <div className="rounded-mds-field bg-mds-bg-page px-mds-16 py-mds-24 text-xs text-mds-text-muted">
            {t("registrationFormBuilder.empty")}
          </div>
        )}

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext
            items={checkboxRows.map(({ field }) => field.fieldKey)}
            strategy={verticalListSortingStrategy}
          >
            <div className="flex flex-col gap-mds-8">
              {checkboxRows.map(({ field, index, isArchived, isRequired }, visibleIndex) => (
                <SortableFieldCard key={field.fieldKey} id={field.fieldKey}>
                  {({ attributes, listeners }) => (
                    <RegistrationFormBuilderField
                      control={control}
                      errors={errors}
                      isArchived={isArchived}
                      index={index}
                      isArchiving={isPending}
                      isPersisted={Boolean(field.id)}
                      isRequired={isRequired}
                      onArchive={archiveField}
                      onDelete={remove}
                      onRestore={restoreField}
                      sortAttributes={attributes}
                      sortListeners={listeners}
                      visibleIndex={visibleIndex}
                    />
                  )}
                </SortableFieldCard>
              ))}
            </div>
          </SortableContext>
        </DndContext>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={isLoading}
          onClick={() => append(createEmptyField(fields.length))}
          data-testid={SETTINGS_PAGE_HANDLES.REGISTRATION_FORM_ADD_FIELD}
        >
          <Plus className="mr-2 size-4" aria-hidden="true" />
          {t("registrationFormBuilder.addField")}
        </Button>
      </SettingsSection>
    </form>
  );
}
