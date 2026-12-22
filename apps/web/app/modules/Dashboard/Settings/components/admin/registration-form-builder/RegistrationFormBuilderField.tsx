import { SUPPORTED_LANGUAGES } from "@repo/shared";
import { Archive, GripVertical, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Controller, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { LanguageSelector } from "~/components/LanguageSelector/LanguageSelector";
import { LinkOnlyEditor } from "~/components/RichText/LinkOnlyEditor";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { FormValidationError } from "~/components/ui/form-validation-error";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { cn } from "~/lib/utils";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../../e2e/data/settings/handles";

import type { RegistrationFormValues } from "./registrationFormBuilder.utils";
import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import type { SupportedLanguages } from "@repo/shared";
import type { Control, FieldErrors } from "react-hook-form";

type RegistrationFormBuilderFieldProps = {
  control: Control<RegistrationFormValues>;
  errors: FieldErrors<RegistrationFormValues>;
  isArchived: boolean;
  isPersisted: boolean;
  index: number;
  isArchiving: boolean;
  isRequired: boolean;
  onArchive: (index: number) => void;
  onDelete: (index: number) => void;
  onRestore: (index: number) => void;
  sortAttributes: DraggableAttributes;
  sortListeners: DraggableSyntheticListeners | undefined;
  visibleIndex: number;
};

const stripHtmlTags = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function RegistrationFormBuilderField({
  control,
  errors,
  isArchived,
  isPersisted,
  index,
  isArchiving,
  isRequired,
  onArchive,
  onDelete,
  onRestore,
  sortAttributes,
  sortListeners,
  visibleIndex,
}: RegistrationFormBuilderFieldProps) {
  const { t } = useTranslation();
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const interfaceLanguage = useLanguageStore((state) => state.language);
  const [editedLanguage, setEditedLanguage] = useState<SupportedLanguages>(interfaceLanguage);
  const headingLabel = t("registrationFormBuilder.field.heading", {
    index: visibleIndex + 1,
  });

  const getLabelErrorMessage = (language: SupportedLanguages) => {
    const languageError = errors.fields?.[index]?.label?.[language];

    if (typeof languageError?.message !== "string") {
      return undefined;
    }

    return t(languageError.message);
  };

  const languagesMissingLabel = Object.values(SUPPORTED_LANGUAGES).filter(
    (language) => language !== editedLanguage && getLabelErrorMessage(language),
  );

  const fieldLabels = useWatch({ control, name: `fields.${index}.label` });
  const labelPreview = stripHtmlTags(fieldLabels?.[interfaceLanguage] ?? "");

  const hasFieldError = Boolean(errors.fields?.[index]);
  const requiredBadgeLabel = t(
    isRequired
      ? "registrationFormBuilder.field.requiredBadge"
      : "registrationFormBuilder.field.optionalBadge",
  );

  const renderStateActionButton = () =>
    match({ isPersisted, isArchived })
      .with({ isPersisted: false }, () => (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 text-mds-text-muted hover:text-mds-text-error"
          disabled={isArchiving}
          onClick={() => onDelete(index)}
          aria-label={t("common.button.delete")}
          data-testid={SETTINGS_PAGE_HANDLES.registrationFormFieldDelete(index)}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      ))
      .with({ isArchived: true }, () => (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 text-mds-text-muted hover:text-mds-text"
          disabled={isArchiving}
          onClick={() => onRestore(index)}
          aria-label={t("registrationFormBuilder.field.restore")}
          data-testid={SETTINGS_PAGE_HANDLES.registrationFormFieldRestore(index)}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
        </Button>
      ))
      .otherwise(() => (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 text-mds-text-muted hover:text-mds-text"
          disabled={isArchiving}
          onClick={() => onArchive(index)}
          aria-label={t("registrationFormBuilder.field.archive")}
          data-testid={SETTINGS_PAGE_HANDLES.registrationFormFieldArchive(index)}
        >
          <Archive className="size-4" aria-hidden="true" />
        </Button>
      ));

  return (
    <div
      className={cn(
        "flex items-center gap-mds-12 rounded-mds-field border bg-mds-bg-surface py-mds-8 pl-mds-8 pr-mds-8",
        hasFieldError ? "border-mds-border-error" : "border-mds-border",
        { "opacity-60": isArchived },
      )}
      data-testid={SETTINGS_PAGE_HANDLES.registrationFormField(index)}
    >
      <button
        type="button"
        className="flex size-8 shrink-0 cursor-grab items-center justify-center rounded-mds-field-sm text-mds-text-muted hover:text-mds-text active:cursor-grabbing"
        aria-label={headingLabel}
        {...sortAttributes}
        {...sortListeners}
      >
        <GripVertical className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        className="min-w-0 flex-1 truncate text-left text-sm text-mds-text hover:underline disabled:no-underline"
        disabled={isArchiving || isArchived}
        onClick={() => setIsEditDialogOpen(true)}
      >
        {labelPreview || headingLabel}
      </button>
      {isArchived && (
        <span className="shrink-0 rounded-mds-pill bg-mds-bg-subtle px-mds-12 py-mds-4 font-mds-display text-mds-button-sm font-semibold uppercase tracking-[0.1em] text-mds-text-secondary">
          {t("registrationFormBuilder.field.archivedBadge")}
        </span>
      )}
      <span
        className={cn(
          "shrink-0 rounded-mds-pill px-mds-12 py-mds-4 font-mds-display text-mds-button-sm font-semibold uppercase tracking-[0.1em]",
          isRequired
            ? "bg-primary-100 text-primary-800"
            : "border border-primary-200 text-primary-700",
        )}
      >
        {requiredBadgeLabel}
      </span>
      <div className="flex shrink-0 items-center">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 text-mds-text-muted hover:text-mds-text"
          disabled={isArchiving || isArchived}
          onClick={() => setIsEditDialogOpen(true)}
          aria-label={t("common.button.edit")}
          data-testid={SETTINGS_PAGE_HANDLES.registrationFormFieldEdit(index)}
        >
          <Pencil className="size-4" aria-hidden="true" />
        </Button>
        {renderStateActionButton()}
      </div>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent
          className="max-h-[90dvh] max-w-3xl overflow-y-auto p-0"
          data-testid={SETTINGS_PAGE_HANDLES.registrationFormFieldDialog(index)}
        >
          <DialogHeader className="border-b border-border px-6 pb-4 pt-6">
            <DialogTitle className="h5 text-neutral-900">{headingLabel}</DialogTitle>
            <DialogDescription className="body-sm text-muted-foreground">
              {t("registrationFormBuilder.field.cardDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-mds-16 px-6 pb-6">
            <div className="flex items-center justify-between gap-mds-24 rounded-mds-field border border-mds-border p-mds-16">
              <div className="flex flex-col gap-mds-4">
                <Label
                  htmlFor={`registration-field-${index}-required`}
                  className="text-sm font-semibold text-mds-text"
                >
                  {t("registrationFormBuilder.field.required")}
                </Label>
                <p className="text-xs text-mds-text-muted">
                  {t("registrationFormBuilder.field.requiredDescription")}
                </p>
              </div>
              <Controller
                control={control}
                name={`fields.${index}.required`}
                render={({ field }) => (
                  <Switch
                    id={`registration-field-${index}-required`}
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    data-testid={SETTINGS_PAGE_HANDLES.registrationFormFieldRequired(index)}
                  />
                )}
              />
            </div>

            <div className="flex flex-col gap-mds-12 rounded-mds-field border border-mds-border p-mds-16">
              <div className="flex flex-wrap items-center justify-between gap-mds-12">
                <div className="flex flex-col gap-mds-4">
                  <p className="text-sm font-semibold text-mds-text">
                    {t("registrationFormBuilder.field.languageLabel", {
                      language: t(`common.languages.${editedLanguage}`),
                    })}
                  </p>
                  <p className="text-xs text-mds-text-muted">
                    {t("registrationFormBuilder.field.languageDescription")}
                  </p>
                </div>
                <LanguageSelector
                  formKey={`registration-field-${index}-language`}
                  value={editedLanguage}
                  onChange={setEditedLanguage}
                  isCreateMode
                  testIds={{
                    select: SETTINGS_PAGE_HANDLES.registrationFormFieldLanguageSelect(index),
                    option: (language) =>
                      SETTINGS_PAGE_HANDLES.registrationFormFieldLanguageOption(index, language),
                  }}
                />
              </div>

              <Controller
                key={editedLanguage}
                control={control}
                name={`fields.${index}.label.${editedLanguage}`}
                render={({ field }) => (
                  <LinkOnlyEditor
                    content={field.value}
                    enableLinkClick
                    onChange={field.onChange}
                    placeholder={t("registrationFormBuilder.field.labelPlaceholder")}
                    editorTestId={SETTINGS_PAGE_HANDLES.registrationFormFieldLabel(
                      index,
                      editedLanguage,
                    )}
                  />
                )}
              />
              <div
                data-testid={SETTINGS_PAGE_HANDLES.registrationFormFieldLabelError(
                  index,
                  editedLanguage,
                )}
              >
                <FormValidationError message={getLabelErrorMessage(editedLanguage)} />
              </div>

              {languagesMissingLabel.length > 0 && (
                <p
                  className="text-sm text-mds-text-error"
                  data-testid={SETTINGS_PAGE_HANDLES.registrationFormFieldMissingLanguages(index)}
                >
                  {t("registrationFormBuilder.field.missingLanguages", {
                    languages: languagesMissingLabel
                      .map((language) => t(`common.languages.${language}`))
                      .join(", "),
                  })}
                </p>
              )}
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                onClick={() => setIsEditDialogOpen(false)}
                data-testid={SETTINGS_PAGE_HANDLES.registrationFormFieldClose(index)}
              >
                {t("common.button.close")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
