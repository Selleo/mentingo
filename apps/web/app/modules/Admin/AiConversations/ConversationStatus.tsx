import { AI_THREAD_STATUSES } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { StatusBadge } from "~/components/ui/status-badge";

const variants = {
  [AI_THREAD_STATUSES.ACTIVE]: "progress",
  [AI_THREAD_STATUSES.COMPLETED]: "positive",
  [AI_THREAD_STATUSES.ARCHIVED]: "neutral",
} as const;

export function ConversationStatus({ status }: { status: keyof typeof variants }) {
  const { t } = useTranslation();

  return (
    <StatusBadge variant={variants[status]} hasDot className="whitespace-nowrap">
      {t(`aiConversations.statuses.${status}`)}
    </StatusBadge>
  );
}
