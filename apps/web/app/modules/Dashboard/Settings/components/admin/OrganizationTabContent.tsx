import { useStripeConfigured } from "~/api/queries/useStripeConfigured";

import { AgeLimitSelect } from "./AgeLimitSelect";
import { ConfigurationStatus } from "./ConfigurationStatus";
import { DefaultCourseCurrencySelect } from "./DefaultCourseCurrencySelect";
import { InviteOnlyRegistration } from "./InviteOnlyRegistration";
import { LiveTrainingMaxParallelSessionsSetting } from "./LiveTrainingMaxParallelSessionsSetting";
import { RegistrationFormBuilder } from "./RegistrationFormBuilder";
import { VoiceUsage } from "./VoiceUsage";

import type { GlobalSettings } from "../../types";

interface OrganizationTabContentProps {
  globalSettings: GlobalSettings;
  canManageUsers: boolean;
}

export default function OrganizationTabContent({
  globalSettings,
  canManageUsers,
}: OrganizationTabContentProps) {
  const { data: stripeConfigured } = useStripeConfigured();

  return (
    <>
      <ConfigurationStatus />
      <InviteOnlyRegistration inviteOnlyRegistration={globalSettings.inviteOnlyRegistration} />
      {canManageUsers && <RegistrationFormBuilder />}
      {stripeConfigured?.enabled && (
        <DefaultCourseCurrencySelect currentCurrency={globalSettings.defaultCourseCurrency} />
      )}
      <AgeLimitSelect limit={globalSettings.ageLimit} />
      <LiveTrainingMaxParallelSessionsSetting
        value={globalSettings.liveTrainingMaxParallelSessions}
      />
      <VoiceUsage />
    </>
  );
}
