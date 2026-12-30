import { useTranslation } from "react-i18next";

import { KpiStrip } from "~/components/KpiStrip/KpiStrip";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { getNextExpiry } from "../utils/competenciesExpiry.utils";
import { REQUIREMENT_FILTER_VALUES, getRequirementState } from "../utils/competencySubject.utils";

import type { CompetencySubjectModel } from "../hooks/competencies-hook-models.types";

type CompetencySubjectKpisProps = Pick<
  CompetencySubjectModel,
  "assessment" | "requirementRows" | "workspace"
>;

/** How ready a person is for their profiles. Renders nothing when no requirement is set. */
export function CompetencySubjectKpis({
  assessment,
  requirementRows,
  workspace,
}: CompetencySubjectKpisProps) {
  const { t, i18n } = useTranslation();
  if (!assessment || assessment.coverage === null || !assessment.requirementCount) return null;

  const { metCount, requirementCount } = assessment;
  const { asOf, warningDays } = workspace;
  const missingCount = requirementCount - metCount;
  // Rounded down, so 100% always means that every requirement is met.
  const readiness = Math.floor((metCount / requirementCount) * 100);
  const expiringRows = requirementRows.filter(
    (row) => getRequirementState(row) === REQUIREMENT_FILTER_VALUES.EXPIRING,
  );
  const nextExpiry = getNextExpiry(expiringRows, asOf, warningDays);

  const getExpiringCaption = () => {
    if (warningDays === null) return t("competencies.overview.expiringOff");
    if (!nextExpiry) return t("competencies.employee.noExpiring");
    const date = formatLocalizedDate(i18n.language, nextExpiry.effectiveUntil);
    return `${nextExpiry.competencyName} · ${t("competencies.expiresOn", { date })}`;
  };

  return (
    <KpiStrip
      ariaLabel={t("competencies.overview.readiness")}
      items={[
        {
          key: "readiness",
          label: t("competencies.overview.readiness"),
          value: readiness,
          unit: "%",
          rate: readiness,
          caption: t("competencies.requirementsMet", { met: metCount, total: requirementCount }),
          isHighlighted: true,
        },
        {
          key: "missing",
          label: t("competencies.kpi.toGet"),
          value: missingCount,
          caption: t(
            missingCount > 0 ? "competencies.kpi.toGetNote" : "competencies.allRequirementsMet",
          ),
        },
        {
          key: "expiring",
          label: t("competencies.readiness.expiring"),
          value: warningDays === null ? "–" : expiringRows.length,
          caption: getExpiringCaption(),
        },
      ]}
    />
  );
}
