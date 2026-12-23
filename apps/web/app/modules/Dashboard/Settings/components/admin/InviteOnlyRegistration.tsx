import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useUpdateInviteOnlyRegistration } from "~/api/mutations/admin/useUpdateInviteOnlyRegistration";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

type InviteOnlyRegistrationProps = {
  inviteOnlyRegistration: boolean;
};

export function InviteOnlyRegistration({ inviteOnlyRegistration }: InviteOnlyRegistrationProps) {
  const { t } = useTranslation();
  const [isInviteOnly, setIsInviteOnly] = useState(inviteOnlyRegistration);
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
    </SettingsSection>
  );
}
