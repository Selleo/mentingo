import LoginMethods from "./LoginMethods";
import RoleBasedMFAEnforcementSwitch from "./RoleBasedMFAEnforcementSwitch";
import { UploadFilesToLoginPage } from "./UploadFilesToLoginPage";

import type { GlobalSettings } from "../../types";

interface LoginMethodsTabContentProps {
  globalSettings: GlobalSettings;
  canManageEnvs: boolean;
}

export function LoginMethodsTabContent({
  globalSettings,
  canManageEnvs,
}: LoginMethodsTabContentProps) {
  return (
    <>
      {canManageEnvs && <LoginMethods />}
      <RoleBasedMFAEnforcementSwitch MFAEnforcedRoles={globalSettings.MFAEnforcedRoles} />
      <UploadFilesToLoginPage />
    </>
  );
}
