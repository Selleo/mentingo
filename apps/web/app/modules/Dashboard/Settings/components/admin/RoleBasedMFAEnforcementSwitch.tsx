import { SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { Check } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useUpdateMFAEnforcedRoles } from "~/api/mutations/admin/useUpdateMFAEnforcedRoles";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import type { GetPublicGlobalSettingsResponse } from "~/api/generated-api";

interface MFAEnforcementSwitchProps {
  MFAEnforcedRoles: GetPublicGlobalSettingsResponse["data"]["MFAEnforcedRoles"];
}

const MFA_ENFORCEMENT_ROLE_VALUES = [
  SYSTEM_ROLE_SLUGS.ADMIN,
  SYSTEM_ROLE_SLUGS.GROUP_MANAGER,
  SYSTEM_ROLE_SLUGS.CONTENT_CREATOR,
  SYSTEM_ROLE_SLUGS.TRAINER,
  SYSTEM_ROLE_SLUGS.REVIEWER,
  SYSTEM_ROLE_SLUGS.STUDENT,
] as const;

type MFAEnforcementRole = (typeof MFA_ENFORCEMENT_ROLE_VALUES)[number];

export default function RoleBasedMFAEnforcementSwitch({
  MFAEnforcedRoles,
}: MFAEnforcementSwitchProps) {
  const { t } = useTranslation();

  const getSavedRoleStates = () =>
    Object.fromEntries(
      MFA_ENFORCEMENT_ROLE_VALUES.map((role) => [role, MFAEnforcedRoles.includes(role)]),
    ) as Record<MFAEnforcementRole, boolean>;

  const [roleStates, setRoleStates] = useState(getSavedRoleStates);

  const resetRoleStates = () => setRoleStates(getSavedRoleStates());

  const { mutate: updateMFAEnforcedRoles, isPending } = useUpdateMFAEnforcedRoles();

  const toggleRoleSwitch = (role: MFAEnforcementRole) => {
    setRoleStates((prev) => ({
      ...prev,
      [role]: !prev[role],
    }));
  };

  const hasChanges = () => {
    return MFA_ENFORCEMENT_ROLE_VALUES.some((role) => {
      const wasEnforced = MFAEnforcedRoles.includes(role);
      const isEnforced = roleStates[role];
      return wasEnforced !== isEnforced;
    });
  };

  const saveMFAEnforcement = () => {
    if (hasChanges()) {
      const updateData = MFA_ENFORCEMENT_ROLE_VALUES.reduce<Record<string, boolean>>(
        (roles, role) => {
          roles[role] = roleStates[role];
          return roles;
        },
        {},
      );

      updateMFAEnforcedRoles(updateData);
    }
  };

  return (
    <SettingsSection
      id="mfa-enforcement"
      data-testid={SETTINGS_PAGE_HANDLES.MFA_ENFORCEMENT_CARD}
      title={t("MFAEnforcementView.header")}
      description={t("MFAEnforcementView.description")}
      footer={
        <>
          <Button
            variant="outline"
            disabled={isPending || !hasChanges()}
            onClick={resetRoleStates}
            data-testid={SETTINGS_PAGE_HANDLES.MFA_ENFORCEMENT_CANCEL}
          >
            {t("common.button.cancel")}
          </Button>
          <Button
            disabled={isPending || !hasChanges()}
            type="submit"
            onClick={saveMFAEnforcement}
            data-testid={SETTINGS_PAGE_HANDLES.MFA_ENFORCEMENT_SAVE}
          >
            {t("common.button.save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-mds-8 self-start">
        {MFA_ENFORCEMENT_ROLE_VALUES.map((role) => {
          const isEnforced = roleStates[role];

          return (
            <button
              key={role}
              type="button"
              aria-pressed={isEnforced}
              onClick={() => toggleRoleSwitch(role)}
              data-testid={SETTINGS_PAGE_HANDLES.mfaRoleSwitch(role)}
              className={cn(
                "inline-flex h-8 items-center gap-mds-4 rounded-mds-field-sm border border-mds-border bg-mds-bg-surface px-mds-12 text-xs font-medium text-mds-text transition-colors duration-mds-control ease-mds-out hover:border-mds-text-muted hover:text-mds-text focus-visible:outline-none focus-visible:shadow-mds-focus-ring",
                {
                  "border-mds-text bg-mds-text text-mds-text-inverse hover:border-mds-text hover:text-mds-text-inverse":
                    isEnforced,
                },
              )}
            >
              {isEnforced && <Check className="size-3.5" aria-hidden="true" />}
              {t(`MFAEnforcementView.roles.${role}`)}
            </button>
          );
        })}
      </div>
    </SettingsSection>
  );
}
