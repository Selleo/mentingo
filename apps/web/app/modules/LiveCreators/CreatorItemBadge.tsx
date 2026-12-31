import { ChevronDown, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { StatusBadge, statusBadgeVariants } from "~/components/ui/status-badge";
import { cn } from "~/lib/utils";

import { CreatorAskButton } from "./CreatorAskButton";
import { useCreatorItem } from "./useCreatorItem";
import { useCreatorItemMenu } from "./useCreatorItemMenu";

import type { LiveCreatorItem } from "./liveCreator.types";

const BADGE_VARIANTS = { new: "positive", changed: "progress", removed: "danger" } as const;

/**
 * Says how a draft element differs from the saved version, and opens everything the author can do
 * with it: read why AI suggests it or ask for a change.
 */
export function CreatorItemBadge({
  id,
  label,
  kind,
  className,
}: {
  id: string;
  label: string;
  kind?: LiveCreatorItem["kind"];
  className?: string;
}) {
  const { t } = useTranslation();
  const { active, status } = useCreatorItem(id);
  const { isMarked } = useCreatorItemMenu(id);
  if (active)
    return (
      <StatusBadge variant="brand" className={className}>
        <Loader2 aria-hidden className="size-3 motion-safe:animate-spin" />
        {t("liveCreator.status.writing")}
      </StatusBadge>
    );
  if (!status || !isMarked) return null;
  const statusLabel = t(`liveCreator.status.${status}`);
  return (
    <CreatorAskButton id={id} label={label} kind={kind}>
      <button
        type="button"
        className={cn(
          statusBadgeVariants({ variant: BADGE_VARIANTS[status] }),
          "transition-shadow hover:ring-1 hover:ring-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current data-[state=open]:ring-1 data-[state=open]:ring-current",
          className,
        )}
        aria-label={`${statusLabel}: ${label}`}
      >
        {statusLabel}
        <ChevronDown aria-hidden className="size-3" strokeWidth={2.5} />
      </button>
    </CreatorAskButton>
  );
}
