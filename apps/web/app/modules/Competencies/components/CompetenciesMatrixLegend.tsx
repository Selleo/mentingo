import { useTranslation } from "react-i18next";

import { MATRIX_STATUSES } from "../utils/competenciesOverview.utils";

import { CompetencyMatrixCell } from "./CompetencyMatrixCell";

export function CompetenciesMatrixLegend({ showsExpiring }: { showsExpiring: boolean }) {
  const { t } = useTranslation();
  const items = [
    { status: MATRIX_STATUSES.MET, label: t("competencies.met") },
    { status: MATRIX_STATUSES.MISSING, label: t("competencies.overview.legendLevels") },
    ...(showsExpiring
      ? [{ status: MATRIX_STATUSES.EXPIRING, label: t("competencies.expiring") }]
      : []),
  ];

  return (
    <ul
      aria-label={t("competencies.statusLegend")}
      className="details flex flex-wrap gap-x-mds-16 gap-y-mds-8 text-mds-text-muted"
    >
      {items.map(({ status, label }) => (
        <li key={status} className="inline-flex items-center gap-mds-8">
          <CompetencyMatrixCell status={status} levels="1/2" />
          {label}
        </li>
      ))}
    </ul>
  );
}
