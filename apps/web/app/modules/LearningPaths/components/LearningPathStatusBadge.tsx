import { LEARNING_PATH_STATUSES, type LearningPathStatus } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { StatusBadge } from "~/components/ui/status-badge";

import type { ComponentProps } from "react";

type LearningPathStatusBadgeProps = {
  status: LearningPathStatus;
};

const statusVariants = {
  [LEARNING_PATH_STATUSES.DRAFT]: "neutral",
  [LEARNING_PATH_STATUSES.PUBLISHED]: "brand",
  [LEARNING_PATH_STATUSES.PRIVATE]: "warning",
} as const satisfies Record<LearningPathStatus, ComponentProps<typeof StatusBadge>["variant"]>;

export function LearningPathStatusBadge({ status }: LearningPathStatusBadgeProps) {
  const { t } = useTranslation();

  return (
    <StatusBadge variant={statusVariants[status]} hasDot>
      {t(`learningPathsView.status.${status}`)}
    </StatusBadge>
  );
}
