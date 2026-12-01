import { Globe2, Plus } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { Switch } from "~/components/ui/switch";
import { Textarea } from "~/components/ui/textarea";
import { useAuthoringPopupRef } from "~/modules/CourseAuthoring/hooks/useAuthoringPopupRef";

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
  const fieldId = useId();
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [portal, setPortal] = useState<HTMLElement | null>(null);

  const registerTrigger = useCallback((button: HTMLButtonElement | null) => {
    trigger.current = button;
    setPortal(button?.closest<HTMLElement>("[data-vaul-drawer]") ?? null);
  }, []);
  const researchId = `${fieldId}-research`;
  const topicId = `${fieldId}-topic`;
  const urlsId = `${fieldId}-urls`;
  const dismiss = useCallback(() => onOpenChange(false), [onOpenChange]);
  const popupRef = useAuthoringPopupRef(dismiss);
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
          className="size-8 rounded-lg text-neutral-700"
        >
          <Plus className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        ref={popupRef}
        data-course-authoring-popup
        data-vaul-no-drag
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        align="start"
        side="top"
        portalContainer={portal ?? undefined}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          onOpenChange(false);
          trigger.current?.focus();
        }}
        className="z-[70] max-h-[50dvh] w-[min(20rem,calc(100vw-2rem))] overflow-auto rounded-xl p-1.5"
      >
        <CreatorSources snapshot={snapshot} disabled={disabled} mutation={mutation} />
        {snapshot.domain === "competencies" && (
          <div className="mt-1 border-t border-neutral-100 pt-1 dark:border-neutral-800">
            <div className="flex h-9 items-center gap-2.5 px-2">
              <Globe2 aria-hidden="true" className="size-4 shrink-0 text-neutral-600" />
              <Label
                htmlFor={researchId}
                className="min-w-0 flex-1 cursor-pointer truncate text-sm font-medium"
              >
                {t("liveCreator.research")}
              </Label>
              <Switch
                id={researchId}
                disabled={disabled}
                checked={research.enabled}
                onCheckedChange={(enabled) => onResearchChange({ ...research, enabled })}
              />
            </div>
            {research.enabled && (
              <div className="grid gap-1.5 px-2 pb-2 pt-1 motion-safe:duration-150 motion-safe:animate-in motion-safe:fade-in">
                <Label htmlFor={topicId} className="text-xs text-neutral-600">
                  {t("liveCreator.publicTopic")}
                </Label>
                <Input
                  disabled={disabled}
                  id={topicId}
                  className="h-8 text-sm"
                  maxLength={1000}
                  value={research.query}
                  onChange={(event) => onResearchChange({ ...research, query: event.target.value })}
                />
                <Label htmlFor={urlsId} className="mt-1 text-xs text-neutral-600">
                  {t("liveCreator.urls")}
                </Label>
                <Textarea
                  disabled={disabled}
                  id={urlsId}
                  rows={2}
                  className="min-h-0 resize-none text-sm"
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
