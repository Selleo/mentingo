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
  const assignedCount = counts.all - counts.no_track;
  // Someone whose confirmation expires soon still meets every requirement today.
  const readyCount = counts.met + counts.expiring;
  const readiness = assignedCount ? Math.round((readyCount / assignedCount) * 100) : null;

  return (
    <KpiStrip
      ariaLabel={t("competencies.overview.readiness")}
      items={[
        {
          key: "readiness",
          label: t("competencies.workReadiness"),
          value: readiness ?? "–",
          unit: readiness === null ? undefined : "%",
          rate: readiness,
          caption:
            readiness === null
              ? t("competencies.overview.noTrackNote")
              : t("competencies.overview.readyOfAssigned", {
                  ready: readyCount,
                  count: assignedCount,
                }),
          isHighlighted: true,
        },
        {
          key: "missing",
          label: t("competencies.readiness.gaps"),
          value: counts.missing,
          caption: t("competencies.overview.missingNote"),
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
      ]}
    />
  );
}
