import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
export function CreatorSessionAction({
  count,
  onReview,
  reviewTestId,
}: {
  count: number;
  onReview: () => void;
  reviewTestId?: string;
}) {
  const { t } = useTranslation();
  if (!count) return null;
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="h-7 shrink-0 gap-1.5 px-2 text-xs"
      onClick={onReview}
      data-testid={reviewTestId}
    >
      {t("liveCreator.changes")}
      <span className="rounded-full bg-neutral-100 px-1.5 tabular-nums text-neutral-700">
        {count}
      </span>
      <ChevronRight aria-hidden className="size-3.5" />
    </Button>
  );
}
