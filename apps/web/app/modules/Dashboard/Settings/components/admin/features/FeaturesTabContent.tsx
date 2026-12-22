import { useState } from "react";
import { useTranslation } from "react-i18next";

import { SettingsSection } from "../../SettingsSection";

import { FeatureDisableDialog } from "./FeatureDisableDialog";
import { FeatureRow } from "./FeatureRow";
import { PLATFORM_FEATURE_SECTIONS } from "./platformFeatures.constants";
import { usePlatformFeatures } from "./usePlatformFeatures";

import type { PlatformFeature } from "./platformFeatures.types";
import type { GlobalSettings } from "~/modules/Dashboard/Settings/types";

type FeaturesTabContentProps = {
  globalSettings: GlobalSettings;
  canManageEnvs: boolean;
};

export function FeaturesTabContent({ globalSettings, canManageEnvs }: FeaturesTabContentProps) {
  const { t } = useTranslation();
  const features = usePlatformFeatures(globalSettings, canManageEnvs);
  const [featurePendingDisable, setFeaturePendingDisable] = useState<PlatformFeature | null>(null);

  const sections = PLATFORM_FEATURE_SECTIONS.map((section) => ({
    section,
    features: features.filter(({ definition }) => section.featureIds.includes(definition.id)),
  })).filter(({ features: sectionFeatures }) => sectionFeatures.length > 0);

  const toggleFeature = (feature: PlatformFeature) => {
    if (feature.isEnabled) return setFeaturePendingDisable(feature);

    feature.toggle();
  };

  return (
    <div className="flex flex-col gap-mds-24" data-testid="platform-features">
      {sections.map(({ section, features: sectionFeatures }) => (
        <SettingsSection
          key={section.id}
          id={`${section.id}-preferences`}
          data-testid={section.testId}
          title={t(section.titleKey)}
          description={t(section.descriptionKey)}
          contentClassName="flex flex-col divide-y divide-mds-border"
        >
          {sectionFeatures.map((feature) => (
            <FeatureRow key={feature.definition.id} feature={feature} onToggle={toggleFeature} />
          ))}
        </SettingsSection>
      ))}

      <FeatureDisableDialog
        feature={featurePendingDisable}
        onCancel={() => setFeaturePendingDisable(null)}
        onConfirm={(feature) => {
          feature.toggle();
          setFeaturePendingDisable(null);
        }}
      />
    </div>
  );
}
