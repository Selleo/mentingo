import { Captions, Check, ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { getSegmentedControlItemClassName } from "~/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { cn } from "~/lib/utils";
import { MEDIA_PLAYBACK_RATES } from "~/utils/mediaPlayback";

import { getHlsQualityLabel, type HlsQualityOption, type HlsQualitySelection } from "./hlsQuality";
import { ToolbarIcons } from "./ToolbarIcons";
import { CaptionProgress } from "./transcripts/CaptionProgress";

import type Player from "video.js/dist/types/player";
import type TextTrackSettings from "video.js/dist/types/tracks/text-track-settings";

type PlayerMenusProps = {
  player: Player;
  translating?: boolean;
  options: HlsQualityOption[];
  selection: HlsQualitySelection;
  onSelect: (selection: HlsQualitySelection) => void;
};

const fields = [
  ["font-percent", "Font Size"],
  ["font-family", "Font Family"],
  ["edge-style", "Text Edge Style"],
  ["text-color", "Text", "Color"],
  ["text-opacity", "Text", "Opacity"],
  ["bg-color", "Background", "Color"],
  ["bg-opacity", "Background", "Opacity"],
  ["window-color", "Window", "Color"],
  ["window-opacity", "Window", "Opacity"],
] as const;

function applyCaptionScale(player: Player, settings: TextTrackSettings) {
  const scale = settings.getValues().fontPercent ?? 1;
  const display = player.el().querySelector<HTMLElement>(".vjs-text-track-display");
  display?.style.setProperty("--caption-scale", String(scale));
}

function fullscreenContainer() {
  return document.fullscreenElement instanceof HTMLElement ? document.fullscreenElement : undefined;
}

function Appearance({
  player,
  activeField,
  onFieldChange,
}: {
  player: Player;
  activeField: string | null;
  onFieldChange: (field: string | null) => void;
}) {
  const { t } = useTranslation();
  const [, refresh] = useState(0);
  const settings = player.getChild("textTrackSettings") as TextTrackSettings | undefined;
  if (!settings) return null;
  const apply = () => {
    applyCaptionScale(player, settings);
    settings.updateDisplay();
    settings.saveSettings();
    refresh((previous) => previous + 1);
  };
  // Keep the installed tech's localized options and persisted values as the source of truth.
  return (
    <div className="grid gap-3 px-2 pb-2">
      {fields.map(([name, ...labels]) => {
        const select = settings.el().querySelector<HTMLSelectElement>(`.vjs-${name} > select`);
        if (!select) return null;
        const label = labels.map((part) => player.localize(part)).join(" ");
        return (
          <div
            key={name}
            className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 text-sm"
          >
            <span>{label}</span>
            <Select
              open={activeField === name}
              onOpenChange={(next) => onFieldChange(next ? name : null)}
              value={select.value}
              onValueChange={(value) => {
                select.value = value;
                apply();
              }}
            >
              <SelectTrigger size="sm" aria-label={label} className="gap-2 [&>svg]:shrink-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent
                portalContainer={fullscreenContainer()}
                className="z-[70] max-h-[min(18rem,var(--radix-select-content-available-height))] rounded-mds-card border-mds-border"
              >
                {Array.from(select.options, (option) => (
                  <SelectItem
                    key={option.value}
                    value={option.value}
                    className="min-h-9 rounded-mds-field-sm data-[state=checked]:bg-primary-50 data-[state=checked]:text-primary-700"
                  >
                    <span className="flex items-center gap-2">
                      {option.value.startsWith("#") && (
                        <span
                          aria-hidden
                          className="size-4 shrink-0 rounded-full border border-mds-border"
                          style={{ backgroundColor: option.value }}
                        />
                      )}
                      {option.text}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        );
      })}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          settings.setDefaults();
          apply();
        }}
      >
        {t("videoText.reset")}
      </Button>
    </div>
  );
}

function PlayerMenu({
  label,
  trigger,
  active,
  children,
  player,
}: {
  label: string;
  trigger: ReactNode;
  active?: boolean;
  children: (close: () => void) => ReactNode;
  player: Player;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [appearance, setAppearance] = useState(false);
  const [activeField, setActiveField] = useState<string | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (appearance) back.current?.focus();
  }, [appearance]);
  // Handle Escape before a parent editor dialog can dismiss unsaved changes.
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      if (activeField) setActiveField(null);
      else toggle(false);
    };
    window.addEventListener("keydown", dismiss, true);
    return () => window.removeEventListener("keydown", dismiss, true);
  }, [activeField, open]);
  function toggle(next: boolean) {
    setActiveField(null);
    setOpen(next);
    setAppearance(false);
  }
  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          data-active={active}
          className="mentingo-player-trigger"
        >
          {trigger}
        </button>
      </PopoverTrigger>
      <PopoverContent
        style={{ pointerEvents: "auto" }}
        side="top"
        align="end"
        sideOffset={14}
        collisionPadding={10}
        portalContainer={fullscreenContainer()}
        aria-label={label}
        onKeyDown={(event) => event.stopPropagation()}
        className={cn(
          "mentingo-vjs-quality-selector mentingo-player-menu z-[60] max-h-[min(80dvh,var(--radix-popover-content-available-height))] max-w-[calc(100vw-var(--mds-space-24))] overflow-y-auto rounded-mds-card border-mds-border bg-mds-bg-surface p-2 text-left text-sm text-mds-text-body shadow-xl",
          appearance ? "w-[28rem]" : "w-60",
        )}
      >
        {appearance ? (
          <>
            <button
              ref={back}
              type="button"
              className="mb-2 flex w-full items-center gap-2 rounded-mds-field-sm p-2 font-mds-display text-base font-semibold hover:bg-mds-bg-page"
              onClick={() => setAppearance(false)}
            >
              <ChevronLeft size={18} />
              {t("videoText.appearance")}
            </button>
            <Appearance player={player} activeField={activeField} onFieldChange={setActiveField} />
          </>
        ) : (
          <>
            <h3 className="px-3 py-2 font-mds-display text-base font-semibold">{label}</h3>
            {children(() => toggle(false))}
            {active !== undefined && player.getChild("textTrackSettings") && (
              <div className="mt-1 border-t border-mds-border pt-1">
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-mds-field-sm p-3 font-medium hover:bg-mds-bg-page"
                  onClick={() => setAppearance(true)}
                >
                  <SlidersHorizontal size={16} />
                  {t("videoText.appearance")}
                  <ChevronRight className="ml-auto" size={16} />
                </button>
              </div>
            )}
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

function Choice({
  selected,
  label,
  onSelect,
}: {
  selected: boolean;
  label: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        getSegmentedControlItemClassName(selected),
        "min-h-10 w-full justify-between whitespace-normal text-left leading-snug",
      )}
    >
      {label}
      {selected && <Check size={16} />}
    </button>
  );
}

export function PlayerMenus({
  player,
  translating,
  options,
  selection,
  onSelect,
}: PlayerMenusProps) {
  const { t } = useTranslation();
  const [tracks, setTracks] = useState<TextTrack[]>([]);
  const [rate, setRate] = useState(1);
  useEffect(() => {
    // Video.js exposes numeric getters and length at runtime but omits them from TrackList types.
    const list = player.textTracks?.() as ReturnType<Player["textTracks"]> & ArrayLike<TextTrack>;
    const update = () =>
      setTracks(
        Array.from(list ?? []).filter(
          (track) => track.kind === "captions" || track.kind === "subtitles",
        ),
      );
    const settings = player.getChild?.("textTrackSettings") as TextTrackSettings | undefined;
    if (settings) applyCaptionScale(player, settings);
    const changeRate = () => setRate(player.playbackRate?.() ?? 1);
    const events = ["addtrack", "removetrack", "change"];
    update();
    changeRate();
    events.forEach((event) => list?.addEventListener(event, update));
    player.on("ratechange", changeRate);
    return () => {
      events.forEach((event) => list?.removeEventListener(event, update));
      if (!player.isDisposed()) player.off("ratechange", changeRate);
    };
  }, [player]);
  const showing = tracks.find((track) => track.mode === "showing");
  return (
    <div className="mentingo-vjs-quality-selector">
      <ToolbarIcons player={player} />
      {tracks.length > 0 && (
        <PlayerMenu
          player={player}
          label={t("videoText.captions")}
          active={Boolean(showing)}
          trigger={<Captions size={21} />}
        >
          {(close) => (
            <>
              {[undefined, ...tracks].map((track, index) => (
                <Choice
                  key={index}
                  selected={track === showing}
                  label={
                    track
                      ? track.label || track.language || t("videoText.captions")
                      : t("videoText.off")
                  }
                  onSelect={() => {
                    tracks.forEach((item) => {
                      item.mode = item === track ? "showing" : "disabled";
                    });
                    close();
                  }}
                />
              ))}
              {translating && (
                <div className="px-2 py-1">
                  <CaptionProgress stage="translating" />
                </div>
              )}
            </>
          )}
        </PlayerMenu>
      )}
      <PlayerMenu player={player} label={t("videoText.speed")} trigger={`${rate}×`}>
        {(close) =>
          MEDIA_PLAYBACK_RATES.map((speed) => (
            <Choice
              key={speed}
              selected={rate === speed}
              label={`${speed}×`}
              onSelect={() => {
                player.playbackRate(speed);
                close();
              }}
            />
          ))
        }
      </PlayerMenu>
      {options.length > 0 && (
        <PlayerMenu
          player={player}
          label={t("a11y.videoQuality")}
          trigger={getHlsQualityLabel(selection, options)}
        >
          {(close) =>
            options.map((option) => (
              <Choice
                key={option.value}
                selected={option.value === selection}
                label={option.label}
                onSelect={() => {
                  onSelect(option.value);
                  close();
                }}
              />
            ))
          }
        </PlayerMenu>
      )}
    </div>
  );
}
