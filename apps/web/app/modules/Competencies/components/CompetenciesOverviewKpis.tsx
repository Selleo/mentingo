import { useTranslation } from "react-i18next";

import { useCompetencyPeople } from "~/api/queries/useCompetencyPeople";
import { KpiStrip } from "~/components/KpiStrip/KpiStrip";

import { PICKER_PAGE } from "../utils/competenciesPicker.utils";

type CompetenciesOverviewKpisProps = { canManage: boolean; warningDays: number | null };

/** Readiness of everyone the viewer can see, whatever filters the list below has. */
export function CompetenciesOverviewKpis({
  canManage,
  warningDays,
}: CompetenciesOverviewKpisProps) {
  const { t } = useTranslation();
  const { data } = useCompetencyPeople({
    ...PICKER_PAGE,
    teamOnly: canManage ? undefined : "true",
  });
  if (!data || data.counts.all === 0) return null;

  const { counts } = data;
  const peopleCaption = t("competencies.overview.ofPeople", { count: counts.all });

  return (
    <KpiStrip
      ariaLabel={t("competencies.overview.readiness")}
      items={[
        {
          key: "met",
          label: t("competencies.readiness.ready"),
          value: counts.met,
          rate: (counts.met / counts.all) * 100,
          caption: peopleCaption,
        },
        {
          key: "missing",
          label: t("competencies.readiness.gaps"),
          value: counts.missing,
          caption: t("competencies.overview.missingNote"),
          isHighlighted: counts.missing > 0,
        },
        {
          key: "expiring",
          label: t("competencies.readiness.expiring"),
          value: warningDays === null ? "–" : counts.expiring,
          caption:
            warningDays === null
              ? t("competencies.overview.expiringOff")
              : t("competencies.overview.expiringNote", { count: warningDays }),
        },
        {
          key: "noTrack",
          label: t("competencies.readiness.noTrack"),
          value: counts.no_track,
          caption: t("competencies.overview.noTrackNote"),
        },
      ]}
    />
  );
}
