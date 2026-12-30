import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { StatusBadge } from "~/components/ui/status-badge";

import { COMPETENCY_READINESS } from "../utils/competenciesReadiness.utils";

import type { CompetencyPersonReadiness } from "../competencies.types";

export function CompetencyReadinessBadge({
  readiness,
}: {
  readiness: Pick<CompetencyPersonReadiness, "readiness" | "metCount" | "requirementCount">;
}) {
  const { t } = useTranslation();
  const missingCount = readiness.requirementCount - readiness.metCount;

  return match(readiness.readiness)
    .with(COMPETENCY_READINESS.MET, () => (
      <StatusBadge variant="positive" hasDot className="whitespace-nowrap">
        {t("competencies.readiness.ready")}
      </StatusBadge>
    ))
    .with(COMPETENCY_READINESS.EXPIRING, () => (
      <StatusBadge variant="warning" hasDot className="whitespace-nowrap">
        {t("competencies.readiness.expiring")}
      </StatusBadge>
    ))
    .with(COMPETENCY_READINESS.MISSING, () => (
      <StatusBadge variant="danger" hasDot className="whitespace-nowrap">
        {t("competencies.readiness.missingCount", { count: missingCount })}
      </StatusBadge>
    ))
    .with(COMPETENCY_READINESS.NO_TRACK, () => (
      <StatusBadge variant="neutral" hasDot className="whitespace-nowrap">
        {t("competencies.readiness.noTrack")}
      </StatusBadge>
    ))
    .exhaustive();
}
