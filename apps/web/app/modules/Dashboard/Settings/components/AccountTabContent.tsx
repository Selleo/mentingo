import PersonalDetailsForm from "../forms/PersonalDetailsForm";

import LanguageSelect from "./LanguageSelect";
import { ResetOnboarding } from "./ResetOnboarding";

interface AccountTabContentProps {
  canEditPersonalDetails: boolean;
  canEditContactDetails: boolean;
  canResetOnboarding: boolean;
}

export default function AccountTabContent({
  canEditPersonalDetails,
  canEditContactDetails,
  canResetOnboarding,
}: AccountTabContentProps) {
  return (
    <>
      {canEditPersonalDetails && (
        <PersonalDetailsForm canEditContactDetails={canEditContactDetails} />
      )}
      <LanguageSelect />
      {canResetOnboarding && <ResetOnboarding />}
    </>
  );
}
