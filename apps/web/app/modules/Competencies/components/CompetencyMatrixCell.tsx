import { Check, Clock3 } from "lucide-react";
import { match } from "ts-pattern";

import { cn } from "~/lib/utils";

import { MATRIX_STATUSES } from "../utils/competenciesOverview.utils";

import type { MatrixStatus } from "../utils/competenciesOverview.utils";

type CompetencyMatrixCellProps = {
  status: MatrixStatus;
  /** Shown for a missing requirement, e.g. "1/2". */
  levels: string;
};

export function CompetencyMatrixCell({ status, levels }: CompetencyMatrixCellProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "details-md inline-flex h-6 min-w-8 items-center justify-center rounded-mds-pill px-mds-8 text-mds-text",
        {
          "bg-primary-100 text-primary-800": status === MATRIX_STATUSES.MET,
          "bg-warning-50 text-warning-800": status === MATRIX_STATUSES.EXPIRING,
          "bg-error-50": status === MATRIX_STATUSES.MISSING,
        },
      )}
    >
      {match(status)
        .with(MATRIX_STATUSES.MET, () => <Check className="size-3.5" />)
        .with(MATRIX_STATUSES.EXPIRING, () => <Clock3 className="size-3.5" />)
        .with(MATRIX_STATUSES.MISSING, () => levels)
        .exhaustive()}
    </span>
  );
}
