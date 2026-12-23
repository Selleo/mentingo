import { PlatformLogoForm } from "../../forms/PlatformLogoForm";
import { PlatformSimpleLogoForm } from "../../forms/PlatformSimpleLogoForm";

import { BrandingImagesCard } from "./BrandingImagesCard";
import { CertificateBackgroundUpload } from "./CertificateBackgroundUpload";
import { OrganizationLoginBackgroundUpload } from "./OrganizationLoginBackgroundUpload";
import { OrganizationTheme } from "./OrganizationTheme";
import AdminPreferences from "./Preferences";

import type { GlobalSettings } from "../../types";

interface CustomizePlatformTabContentProps {
  globalSettings: GlobalSettings;
}

export default function CustomizePlatformTabContent({
  globalSettings,
}: CustomizePlatformTabContentProps) {
  return (
    <>
      <OrganizationTheme />
      <BrandingImagesCard>
        <PlatformLogoForm />
        <PlatformSimpleLogoForm />
        <OrganizationLoginBackgroundUpload
          backgroundImage={globalSettings.loginBackgroundImageS3Key}
        />
        <CertificateBackgroundUpload
          certificateBackgroundImage={globalSettings.certificateBackgroundImage}
          platformLogo={globalSettings.platformLogoS3Key}
        />
      </BrandingImagesCard>
      <AdminPreferences globalSettings={globalSettings} />
    </>
  );
}
