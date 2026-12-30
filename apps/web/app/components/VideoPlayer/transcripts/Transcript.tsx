import { Captions as CaptionsIcon, ChevronDown, Copy, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "~/components/ui/select";
import { cn } from "~/lib/utils";

import { captionChoices, timeLabel } from "./captions";
import { TranscriptSearch, timestampClassName } from "./TranscriptSearch";

import type { Captions } from "~/components/VideoPlayer/transcripts/captions.types";

export function Transcript({
  track: original,
  translations,
  time,
  seek,
  expanded,
}: {
  track: Captions;
  translations?: Captions[];
  time: number;
  seek: (seconds: number) => void;
  expanded: boolean;
}) {
  const { t, i18n } = useTranslation();
  const choices = captionChoices(original, translations, i18n.language, t("videoText.original"));
  const [selected, setSelected] = useState("original");
  const current = choices.find((choice) => choice.key === selected) ?? choices[0];
  const track = current.track;
  const [open, setOpen] = useState(expanded);
  const [search, setSearch] = useState("");
  const [follow, setFollow] = useState(true);
  const [copied, setCopied] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const active = track.segments.findIndex(
    (segment) => segment.startMs <= time * 1000 && segment.endMs > time * 1000,
  );
  useEffect(() => {
    if (expanded) setOpen(true);
  }, [expanded]);
  useEffect(() => {
    if (!open || !follow || search) return;
    const container = list.current;
    const row = container?.querySelector<HTMLElement>('[aria-current="true"]');
    if (container && row) container.scrollTop = row.offsetTop - container.clientHeight / 3;
  }, [active, follow, open, search, track]);
  const rows = track.segments.filter((segment) =>
    segment.text.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <section className="not-prose mt-3 overflow-hidden rounded-mds-card border border-mds-border bg-mds-bg-surface px-3 text-sm text-mds-text-body sm:px-4">
      <div className="flex min-h-14 items-center gap-2 py-2">
        <button
          type="button"
          className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left font-mds-display text-base font-semibold"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <CaptionsIcon className="size-4" />
          {t("videoText.title")}
          <ChevronDown className={cn("size-4", open && "rotate-180")} />
        </button>
        {choices.length > 1 ? (
          <Select
            value={current.key}
            onValueChange={(value) => {
              setSelected(value);
              setSearch("");
              setCopied(false);
            }}
          >
            <SelectTrigger
              size="sm"
              className="h-9 w-auto max-w-[43%] gap-2"
              aria-label={t("videoText.captionLanguage")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {choices.map((choice) => (
                <SelectItem key={choice.key} value={choice.key}>
                  {choice.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="max-w-[40%] truncate rounded-full bg-mds-bg-page px-2.5 py-1 text-xs font-medium text-mds-text-muted">
            {current.label}
          </span>
        )}
        {open && (
          <Button
            type="button"
            size="xs"
            className="size-9 p-0 [&_svg]:size-4"
            title={t("videoText.copy")}
            variant="ghost"
            aria-label={t("videoText.copy")}
            onClick={async () => {
              await navigator.clipboard.writeText(
                track.segments.map((segment) => segment.text).join("\n"),
              );
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? <Check /> : <Copy />}
          </Button>
        )}
      </div>
      {open && (
        <>
          <TranscriptSearch value={search} onChange={setSearch} />
          <div
            ref={list}
            className="relative my-3 max-h-72 space-y-1 overflow-y-auto overscroll-contain pr-1"
            onWheel={() => setFollow(false)}
            onTouchMove={() => setFollow(false)}
          >
            {!rows.length && (
              <p className="py-6 text-center text-mds-text-muted">{t("videoText.empty")}</p>
            )}
            {rows.map((segment) => (
              <button
                key={segment.startMs}
                onKeyDown={() => setFollow(false)}
                type="button"
                aria-current={segment === track.segments[active]}
                className="flex w-full items-start gap-3 rounded-mds-field-sm px-2 py-2.5 text-left leading-6 hover:bg-mds-bg-page focus-visible:-outline-offset-2 aria-current:bg-primary-50"
                onClick={() => {
                  seek(segment.startMs / 1000);
                  setFollow(true);
                }}
              >
                <span
                  className={cn(
                    timestampClassName,
                    segment === track.segments[active] && "bg-brand text-contrast",
                  )}
                >
                  {timeLabel(segment.startMs)}
                </span>
                <span className="min-w-0 break-words">{segment.text}</span>
              </button>
            ))}
          </div>
          {!follow && !search && (
            <Button
              className="mb-3 w-full"
              variant="outline"
              size="sm"
              type="button"
              onClick={() => setFollow(true)}
            >
              {t("videoText.follow")}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
