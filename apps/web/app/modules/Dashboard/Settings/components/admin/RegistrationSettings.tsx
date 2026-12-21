import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useUpdateInviteOnlyRegistration } from "~/api/mutations/admin/useUpdateInviteOnlyRegistration";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import { REGISTRATION_FORM_ID, RegistrationFormBuilder } from "./RegistrationFormBuilder";

type RegistrationSettingsProps = {
  inviteOnlyRegistration: boolean;
  canManageRegistrationForm: boolean;
};

export function RegistrationSettings({
  inviteOnlyRegistration,
  canManageRegistrationForm,
}: RegistrationSettingsProps) {
  const { t } = useTranslation();
  const [isInviteOnly, setIsInviteOnly] = useState(inviteOnlyRegistration);
  const [isRegistrationFormDirty, setIsRegistrationFormDirty] = useState(false);
  const { mutate: toggleInviteOnlyRegistration, isPending } = useUpdateInviteOnlyRegistration();

  const changeInviteOnly = (isEnabled: boolean) => {
    setIsInviteOnly(isEnabled);
    toggleInviteOnlyRegistration(undefined, {
      onError: () => setIsInviteOnly(!isEnabled),
    });
  };

  return (
    <SettingsSection
      id="registration"
      data-testid={SETTINGS_PAGE_HANDLES.INVITE_ONLY_REGISTRATION_CARD}
      title={t("registrationFormBuilder.sectionTitle")}
      description={t("registrationFormBuilder.sectionDescription")}
      contentClassName="flex flex-col gap-mds-24"
      footer={
        canManageRegistrationForm && (
          <>
            <Button
              type="reset"
              form={REGISTRATION_FORM_ID}
              variant="outline"
              disabled={!isRegistrationFormDirty}
            >
              {t("common.button.cancel")}
            </Button>
            <Button
              type="submit"
              form={REGISTRATION_FORM_ID}
              disabled={!isRegistrationFormDirty}
              data-testid={SETTINGS_PAGE_HANDLES.REGISTRATION_FORM_SAVE}
            >
              {t("settings.account.saveChanges")}
            </Button>
          </>
        )
      }
    >
      <div className="flex items-center justify-between gap-mds-24">
        <div className="flex flex-col gap-mds-4">
          <Label
            htmlFor="invite-only-registration-switch"
            className="text-sm font-semibold text-mds-text"
          >
            {t("registrationFormBuilder.inviteOnlyTitle")}
          </Label>
          <p className="text-xs text-mds-text-muted">
            {t("registrationFormBuilder.inviteOnlyDescription")}
          </p>
        </div>
        <Switch
          id="invite-only-registration-switch"
          checked={isInviteOnly}
          disabled={isPending}
          onCheckedChange={changeInviteOnly}
          data-testid={SETTINGS_PAGE_HANDLES.INVITE_ONLY_REGISTRATION_SWITCH}
        />
      </div>
      {canManageRegistrationForm && (
        <div>
          <RegistrationFormBuilder onDirtyChange={setIsRegistrationFormDirty} />
        </div>
      )}
    </SettingsSection>
  );
}
