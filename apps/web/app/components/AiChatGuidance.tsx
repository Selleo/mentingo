import { Info } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";

export function AiChatGuidance({
  inline = false,
  productAnalytics = false,
}: {
  inline?: boolean;
  productAnalytics?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const message = [
    t("aiChatGuidance.message"),
    productAnalytics && t("aiChatGuidance.productAnalytics"),
  ]
    .filter(Boolean)
    .join(" ");
  if (inline)
    return (
      <p className="mx-auto mt-1.5 max-w-xl px-2 text-center text-[11px] leading-4 text-neutral-500 dark:text-neutral-400">
        {message}
      </p>
    );
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t("aiChatGuidance.label")}
            className="size-7 shrink-0 self-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-foreground dark:hover:bg-neutral-800"
            onClick={(event) => {
              event.preventDefault();
              setOpen(true);
            }}
          >
            <Info aria-hidden className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent
          side="top"
          align="end"
          sideOffset={6}
          className="z-[90] max-w-[min(17rem,85vw)] rounded-lg px-3 py-2 text-xs leading-relaxed"
        >
          {message}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
