import { zodResolver } from "@hookform/resolvers/zod";
import { MAX_USER_NAME_LENGTH } from "@repo/shared";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { useUpdateUserProfile, useUpsertUserDetails } from "~/api/mutations";
import { useCurrentUserSuspense } from "~/api/queries/useCurrentUser";
import { useUserDetailsSuspense } from "~/api/queries/useUserDetails";
import { Button } from "~/components/ui/button";
import { FormValidationError } from "~/components/ui/form-validation-error";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { cn } from "~/lib/utils";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";
import { ProfilePhotoField } from "../components/ProfilePhotoField";
import { SettingsSection } from "../components/SettingsSection";

import type { PendingProfilePhoto } from "../components/ProfilePhotoField";
import type { TFunction } from "i18next";

const createPersonalDetailsSchema = (t: TFunction) => {
  const nameSchema = z
    .string()
    .trim()
    .min(1, t("settings.account.validation.nameRequired"))
    .max(MAX_USER_NAME_LENGTH, t("common.validation.nameMaxLength", { max: MAX_USER_NAME_LENGTH }));

  return z.object({
    firstName: nameSchema,
    lastName: nameSchema,
    description: z.string(),
    contactEmail: z.string().email(),
    contactPhoneNumber: z.string(),
    jobTitle: z.string(),
  });
};

type PersonalDetailsFormValues = z.infer<ReturnType<typeof createPersonalDetailsSchema>>;

const PROFILE_FIELDS = ["firstName", "lastName"] as const;
const CONTACT_FIELDS = ["description", "contactEmail", "contactPhoneNumber", "jobTitle"] as const;

const FIELD_LABEL_CLASS_NAME = "text-sm font-semibold text-mds-text";
const INVALID_FIELD_CLASS_NAME = "border-red-500 focus:!ring-red-500";

type PersonalDetailsFormProps = {
  canEditContactDetails: boolean;
};

export default function PersonalDetailsForm({ canEditContactDetails }: PersonalDetailsFormProps) {
  const { t } = useTranslation();
  const { data: currentUser } = useCurrentUserSuspense();
  const { data: currentUserDetails } = useUserDetailsSuspense(currentUser?.id ?? "");
  const [pendingPhoto, setPendingPhoto] = useState<PendingProfilePhoto>(undefined);

  const savedValues: PersonalDetailsFormValues = {
    firstName: currentUserDetails?.firstName ?? currentUser?.firstName ?? "",
    lastName: currentUserDetails?.lastName ?? currentUser?.lastName ?? "",
    description: currentUserDetails?.description ?? "",
    contactEmail: currentUserDetails?.contactEmail ?? currentUser?.email ?? "",
    contactPhoneNumber: currentUserDetails?.contactPhone ?? "",
    jobTitle: currentUserDetails?.jobTitle ?? "",
  };

  const {
    register,
    handleSubmit,
    reset,
    resetField,
    formState: { errors, dirtyFields, isDirty, isSubmitting },
  } = useForm<PersonalDetailsFormValues>({
    resolver: zodResolver(createPersonalDetailsSchema(t)),
    defaultValues: savedValues,
  });

  const { mutateAsync: updateUserProfile } = useUpdateUserProfile({
    handleOnSuccess: () => setPendingPhoto(undefined),
  });
  const { mutateAsync: upsertUserDetails } = useUpsertUserDetails();

  const hasPendingPhoto = pendingPhoto !== undefined;
  const hasChanges = isDirty || hasPendingPhoto;

  const discardChanges = () => {
    reset();
    setPendingPhoto(undefined);
  };

  const markFieldsAsSaved = (
    fields: readonly (keyof PersonalDetailsFormValues)[],
    values: PersonalDetailsFormValues,
  ) => fields.forEach((field) => resetField(field, { defaultValue: values[field] }));

  const saveContactDetails = async (values: PersonalDetailsFormValues) => {
    await upsertUserDetails({
      data: {
        description: values.description,
        contactEmail: values.contactEmail,
        contactPhoneNumber: values.contactPhoneNumber,
        jobTitle: values.jobTitle,
      },
    });
    markFieldsAsSaved(CONTACT_FIELDS, values);
  };

  const saveProfile = async (values: PersonalDetailsFormValues) => {
    await updateUserProfile({
      id: currentUser?.id ?? "",
      data: {
        firstName: values.firstName,
        lastName: values.lastName,
        ...(pendingPhoto === null && { userAvatar: null }),
      },
      userAvatar: pendingPhoto ?? undefined,
    });
    markFieldsAsSaved(PROFILE_FIELDS, values);
  };

  const savePersonalDetails = async (values: PersonalDetailsFormValues) => {
    const hasProfileChanges = hasPendingPhoto || PROFILE_FIELDS.some((field) => dirtyFields[field]);
    const hasContactChanges =
      canEditContactDetails && CONTACT_FIELDS.some((field) => dirtyFields[field]);

    try {
      if (hasContactChanges) await saveContactDetails(values);
      if (hasProfileChanges) await saveProfile(values);
    } catch {
      // The mutation hooks show the error; fields that were not saved stay dirty for a retry.
    }
  };

  return (
    <form id="user-details" noValidate onSubmit={handleSubmit(savePersonalDetails)}>
      <SettingsSection
        title={t("settings.account.personalDetails.title")}
        description={t("settings.account.personalDetails.description")}
        contentClassName="grid grid-cols-1 gap-mds-16 md:grid-cols-2"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={!hasChanges || isSubmitting}
              onClick={discardChanges}
              data-testid={SETTINGS_PAGE_HANDLES.USER_DETAILS_CANCEL}
            >
              {t("common.button.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={!hasChanges || isSubmitting}
              data-testid={SETTINGS_PAGE_HANDLES.USER_DETAILS_SAVE}
            >
              {t("settings.account.saveChanges")}
            </Button>
          </>
        }
      >
        <fieldset disabled={isSubmitting} className="contents">
          <div className="md:col-span-2">
            <ProfilePhotoField
              userName={`${savedValues.firstName} ${savedValues.lastName}`}
              savedPhotoUrl={currentUserDetails?.profilePictureUrl ?? null}
              pendingPhoto={pendingPhoto}
              onPendingPhotoChange={setPendingPhoto}
            />
          </div>

          <div className="flex flex-col gap-mds-8">
            <Label htmlFor="firstName" className={FIELD_LABEL_CLASS_NAME}>
              {t("settings.account.field.firstName")}
            </Label>
            <Input
              id="firstName"
              data-testid={SETTINGS_PAGE_HANDLES.USER_DETAILS_FIRST_NAME}
              className={cn({ [INVALID_FIELD_CLASS_NAME]: errors.firstName })}
              {...register("firstName")}
            />
            {errors.firstName?.message && (
              <FormValidationError message={errors.firstName.message} />
            )}
          </div>

          <div className="flex flex-col gap-mds-8">
            <Label htmlFor="lastName" className={FIELD_LABEL_CLASS_NAME}>
              {t("settings.account.field.lastName")}
            </Label>
            <Input
              id="lastName"
              data-testid={SETTINGS_PAGE_HANDLES.USER_DETAILS_LAST_NAME}
              className={cn({ [INVALID_FIELD_CLASS_NAME]: errors.lastName })}
              {...register("lastName")}
            />
            {errors.lastName?.message && <FormValidationError message={errors.lastName.message} />}
          </div>

          {canEditContactDetails && (
            <>
              <div className="flex flex-col gap-mds-8">
                <Label htmlFor="jobTitle" className={FIELD_LABEL_CLASS_NAME}>
                  {t("changeUserInformationView.field.jobTitle")}
                </Label>
                <Input
                  id="jobTitle"
                  data-testid={SETTINGS_PAGE_HANDLES.USER_DETAILS_JOB_TITLE}
                  placeholder={t("changeUserInformationView.placeholder.jobTitle")}
                  {...register("jobTitle")}
                />
              </div>

              <div className="flex flex-col gap-mds-8">
                <Label htmlFor="contactPhoneNumber" className={FIELD_LABEL_CLASS_NAME}>
                  {t("changeUserInformationView.field.phoneNumber")}
                </Label>
                <Input
                  id="contactPhoneNumber"
                  type="tel"
                  data-testid={SETTINGS_PAGE_HANDLES.USER_DETAILS_CONTACT_PHONE}
                  placeholder={t("changeUserInformationView.placeholder.phoneNumber")}
                  {...register("contactPhoneNumber")}
                />
              </div>

              <div className="flex flex-col gap-mds-8 md:col-span-2">
                <Label htmlFor="contactEmail" className={FIELD_LABEL_CLASS_NAME}>
                  {t("changeUserInformationView.field.email")}
                </Label>
                <Input
                  id="contactEmail"
                  type="email"
                  data-testid={SETTINGS_PAGE_HANDLES.USER_DETAILS_CONTACT_EMAIL}
                  placeholder="user@email.com"
                  className={cn({ [INVALID_FIELD_CLASS_NAME]: errors.contactEmail })}
                  {...register("contactEmail")}
                />
                {errors.contactEmail ? (
                  <p
                    className="text-xs text-red-500"
                    data-testid={SETTINGS_PAGE_HANDLES.USER_DETAILS_CONTACT_EMAIL_ERROR}
                  >
                    {errors.contactEmail.message}
                  </p>
                ) : (
                  <small className="text-mds-button-sm text-mds-text-muted">
                    {t("settings.account.field.contactEmailHint")}
                  </small>
                )}
              </div>

              <div className="flex flex-col gap-mds-8 md:col-span-2">
                <Label htmlFor="description" className={FIELD_LABEL_CLASS_NAME}>
                  {t("settings.account.field.about")}
                </Label>
                <Textarea
                  id="description"
                  data-testid={SETTINGS_PAGE_HANDLES.USER_DETAILS_DESCRIPTION}
                  placeholder={t("changeUserInformationView.placeholder.description")}
                  className="min-h-[9rem] resize-none"
                  {...register("description")}
                />
              </div>
            </>
          )}
        </fieldset>
      </SettingsSection>
    </form>
  );
}
