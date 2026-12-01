import { Files, Globe2, Plus } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { Switch } from "~/components/ui/switch";
import { Textarea } from "~/components/ui/textarea";

import { CreatorSources } from "./CreatorSources";

import type { LiveCreatorSnapshot } from "./liveCreator.types";
import type { useChangeCreatorSource } from "~/api/mutations/liveCreators/useChangeCreatorSource";

export type CreatorResearch = { enabled: boolean; query: string; urls: string };
export function CreatorTools({
  snapshot,
  disabled,
  mutation,
  open,
  onOpenChange,
  research,
  onResearchChange,
}: {
  snapshot: LiveCreatorSnapshot;
  disabled: boolean;
  mutation: ReturnType<typeof useChangeCreatorSource>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  research: CreatorResearch;
  onResearchChange: (next: CreatorResearch) => void;
}) {
  const { t } = useTranslation();
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [portal, setPortal] = useState<HTMLElement | null>(null);

  const registerTrigger = useCallback((button: HTMLButtonElement | null) => {
    trigger.current = button;
    setPortal(button?.closest<HTMLElement>("[data-vaul-drawer]") ?? null);
  }, []);
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          ref={registerTrigger}
          type="button"
          aria-label={t("courseAuthoring.tools.attachFiles")}
          data-testid="live-creator-tools"
          variant="ghost"
          size="icon"
          className="size-8 rounded-lg"
        >
          <Plus className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="top"
        portalContainer={portal ?? undefined}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          onOpenChange(false);
          trigger.current?.focus();
        }}
        className="z-[70] max-h-[50dvh] w-[min(22rem,calc(100vw-2rem))] overflow-auto p-3"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Files className="size-4 text-primary-600" />
          {t("courseAuthoring.tools.attachFiles")}
        </h3>
        <CreatorSources snapshot={snapshot} disabled={disabled} mutation={mutation} />
        {snapshot.domain === "competencies" && (
          <div className="mt-3 border-t pt-3">
            <label className="flex items-center justify-between gap-2 text-sm font-medium">
              <span className="flex items-center gap-2">
                <Globe2 className="size-4 text-primary-600" />
                {t("liveCreator.research")}
              </span>
              <Switch
                disabled={disabled}
                checked={research.enabled}
                onCheckedChange={(enabled) => onResearchChange({ ...research, enabled })}
              />
            </label>
            {research.enabled && (
              <div className="mt-3 grid gap-2">
                <Label htmlFor="creator-topic">{t("liveCreator.publicTopic")}</Label>
                <Input
                  disabled={disabled}
                  id="creator-topic"
                  maxLength={1000}
                  value={research.query}
                  onChange={(event) => onResearchChange({ ...research, query: event.target.value })}
                />
                <Label htmlFor="creator-public-urls">{t("liveCreator.urls")}</Label>
                <Textarea
                  disabled={disabled}
                  id="creator-public-urls"
                  rows={2}
                  value={research.urls}
                  onChange={(event) => onResearchChange({ ...research, urls: event.target.value })}
                />
              </div>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
