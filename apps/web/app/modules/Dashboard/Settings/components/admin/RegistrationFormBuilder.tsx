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

import {
  buildUpdateRegistrationFormBody,
  createEmptyField,
  registrationFormSchema,
} from "./registration-form-builder/registrationFormBuilder.utils";
import { RegistrationFormBuilderField } from "./registration-form-builder/RegistrationFormBuilderField";
import { SortableFieldCard } from "./registration-form-builder/SortableFieldCard";

import type { RegistrationFormValues } from "./registration-form-builder/registrationFormBuilder.utils";
import type { DragEndEvent } from "@dnd-kit/core";

export const REGISTRATION_FORM_ID = "registration-form-builder";

type RegistrationFormBuilderProps = {
  onDirtyChange: (isDirty: boolean) => void;
};

export function RegistrationFormBuilder({ onDirtyChange }: RegistrationFormBuilderProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const hydratedVersionRef = useRef<string | null>(null);
  const preserveUnsavedOnHydrateRef = useRef(false);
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

  const getPersistedFields = (formFields: RegistrationFormValues["fields"]) =>
    formFields.filter((field) => Boolean(field.id));

  const savedFieldsBody = JSON.stringify(
    buildUpdateRegistrationFormBody(
      (registrationForm?.fields ?? []).map((field) => ({ ...field, type: "checkbox" as const })),
    ),
  );
  const currentFieldsBody = JSON.stringify(buildUpdateRegistrationFormBody(watchedFields ?? []));
  const isDirty = Boolean(registrationForm) && savedFieldsBody !== currentFieldsBody;

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const resetToSavedFields = () => {
    if (!registrationForm?.fields) return;

    reset({
      fields: registrationForm.fields.map((field, index) => ({
        ...field,
        type: "checkbox" as const,
        displayOrder: index,
      })),
    });
  };

  useEffect(() => {
    if (!registrationForm?.fields) return;

    const serializedFields = JSON.stringify(registrationForm.fields);

    if (hydratedVersionRef.current === serializedFields) return;

    hydratedVersionRef.current = serializedFields;

    const mapPersistedApiFields = () =>
      registrationForm.fields.map((field) => ({
        ...field,
        type: "checkbox" as const,
      }));

    const mapHydratedFields = (persistUnsavedFields: boolean) => {
      const persistedFields = mapPersistedApiFields();
      const localUnsavedFields = persistUnsavedFields
        ? getValues("fields").filter((field) => !field.id)
        : [];

      return [...persistedFields, ...localUnsavedFields].map((field, index) => ({
        ...field,
        displayOrder: index,
      }));
    };

    reset({
      fields: mapHydratedFields(preserveUnsavedOnHydrateRef.current),
    });

    preserveUnsavedOnHydrateRef.current = false;
  }, [getValues, registrationForm?.fields, reset]);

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

  const updateArchivedStatus = async (index: number, archived: boolean) => {
    const previousFields = getValues("fields");
    preserveUnsavedOnHydrateRef.current = true;

    const nextFields = previousFields.map((field, currentIndex) =>
      currentIndex === index ? { ...field, archived } : field,
    );

    reset({ fields: nextFields });

    try {
      await updateRegistrationFormAsync(
        buildUpdateRegistrationFormBody(getPersistedFields(nextFields)),
      );
    } catch {
      reset({ fields: previousFields });
    }
  };

  const handleArchive = async (index: number) => {
    await updateArchivedStatus(index, true);
  };

  const handleRestore = async (index: number) => {
    await updateArchivedStatus(index, false);
  };

  const onSubmit = (values: RegistrationFormValues) => {
    preserveUnsavedOnHydrateRef.current = false;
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
      id={REGISTRATION_FORM_ID}
      onSubmit={handleSubmit(onSubmit, onInvalidSubmit)}
      onReset={(event) => {
        event.preventDefault();
        resetToSavedFields();
      }}
      className="flex flex-col gap-mds-12"
      data-testid={SETTINGS_PAGE_HANDLES.REGISTRATION_FORM_BUILDER_CARD}
    >
      <p className="text-sm font-semibold text-mds-text">
        {t("registrationFormBuilder.consentsTitle")}
      </p>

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
                    onArchive={handleArchive}
                    onDelete={remove}
                    onRestore={handleRestore}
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
        onClick={() => append(createEmptyField(fields.length))}
        data-testid={SETTINGS_PAGE_HANDLES.REGISTRATION_FORM_ADD_FIELD}
      >
        <Plus className="mr-2 size-4" aria-hidden="true" />
        {t("registrationFormBuilder.addField")}
      </Button>
    </form>
  );
}
