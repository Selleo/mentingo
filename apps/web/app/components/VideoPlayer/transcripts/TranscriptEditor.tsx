import { SUPPORTED_LANGUAGES, type VideoProvider } from "@repo/shared";
import { Captions as CaptionsIcon, Download, Pencil, Upload } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useGenerateVideoTranscript } from "~/api/mutations/useGenerateVideoTranscript";
import { useSaveVideoTranscript } from "~/api/mutations/useSaveVideoTranscript";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "~/components/ui/dialog";
import {
  getSegmentedControlItemClassName,
  segmentedControlClassName,
} from "~/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { cn } from "~/lib/utils";

import { VideoPlayer } from "../VideoPlayer";

import { CaptionProgress } from "./CaptionProgress";
import { captionChoices, captionLabel, parseSubtitles, timeLabel, toVtt } from "./captions";
import { TranscriptSearch, timestampClassName } from "./TranscriptSearch";

import type { GetVideoTranscriptEditorResponse } from "~/api/generated-api";
import type { Captions } from "~/components/VideoPlayer/transcripts/captions.types";

type Props = {
  videoId: string;
  src: string;
  provider: VideoProvider;
  data: GetVideoTranscriptEditorResponse["data"];
};
export function TranscriptEditor({ videoId, src, provider, data }: Props) {
  const { t, i18n } = useTranslation();
  const {
    mutate: generate,
    isPending: isGenerating,
    error: generationError,
    reset: resetGeneration,
  } = useGenerateVideoTranscript(videoId);
  const {
    mutate: save,
    isPending: isSaving,
    error: saveError,
    reset: resetSave,
  } = useSaveVideoTranscript(videoId);
  const isPending = isGenerating || isSaving;
  const file = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<{ track: Captions; revision?: string; imported: boolean }>();
  const [showSaved, setShowSaved] = useState(false);
  const [languageKey, setLanguageKey] = useState("original");
  const [filter, setFilter] = useState("");
  const [seek, setSeek] = useState({ seconds: 0, request: 0 });
  const [seconds, setSeconds] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const open = (track: Captions, imported: boolean) => {
    setShowSaved(false);
    setDraft({ track, revision: data.revision, imported });
    setLanguageKey("original");
    setFilter("");
    setInvalid(false);
    resetSave();
    resetGeneration();
    setSeconds(0);
    setSeek({ seconds: 0, request: 0 });
  };
  const selectLanguage = useCallback((key: string) => {
    setLanguageKey(key);
    setFilter("");
  }, []);
  if (data.status === "processing" || (isGenerating && !data.track))
    return (
      <div contentEditable={false} className="w-full border-t border-mds-border pt-3">
        <CaptionProgress />
      </div>
    );
  const translating = data.translationStatus === "processing" || isGenerating;
  const replacing = Boolean(draft?.imported && data.track);
  const reviewingSaved = replacing && showSaved;
  const previewSource = reviewingSaved ? data.track : draft?.track;
  const currentDraft =
    reviewingSaved || (draft && !draft.imported && draft.revision === data.revision);
  const translations = currentDraft ? data.translations : undefined;
  const choices = previewSource
    ? captionChoices(previewSource, translations, i18n.language, t("videoText.original"))
    : [];
  const preview = choices.find((choice) => choice.key === languageKey) ?? choices[0];
  const mutationError = draft ? saveError : generationError;
  const error = mutationError && (
    <span role="alert" className="text-error-600">
      {getTranslatedApiErrorMessage(mutationError, t, t("videoText.error"), {
        allowUntranslatedMessage: false,
      })}
    </span>
  );
  return (
    <div
      contentEditable={false}
      className="flex w-full flex-wrap items-center gap-2 border-t border-mds-border pt-3 text-sm text-mds-text-body"
    >
      <CaptionsIcon className="size-4" />
      {data.track && (
        <>
          <span className="font-medium">
            {captionChoices(data.track, data.translations, i18n.language, t("videoText.original"))
              .map((choice) => choice.label)
              .join(" · ")}
          </span>
          {translating && <CaptionProgress stage="translating" />}
          {!translating &&
            data.canGenerate &&
            (!data.translationStatus || data.translationStatus === "failed") && (
              <Button
                type="button"
                size="xs"
                variant="ghost"
                disabled={isPending}
                onClick={() => generate()}
              >
                {data.translationStatus === "failed"
                  ? t("videoText.retryTranslation")
                  : t("videoText.translate")}
              </Button>
            )}
          <Button
            type="button"
            className="ml-auto gap-2 px-3"
            size="xs"
            variant="outline"
            disabled={isPending}
            onClick={() => {
              if (data.track) open(data.track, false);
            }}
          >
            <Pencil className="size-4" />
            {t("videoText.edit")}
          </Button>
        </>
      )}
      {data.status === "waiting" && <CaptionProgress stage="waiting" />}
      {!data.track && data.canGenerate && data.status !== "waiting" && (
        <Button
          type="button"
          size="xs"
          disabled={isPending}
          variant="ghost"
          onClick={() => generate()}
        >
          {data.status === "failed" ? t("videoText.retry") : t("videoText.generate")}
        </Button>
      )}
      <input
        ref={file}
        type="file"
        className="hidden"
        accept=".vtt,.srt"
        onChange={async (event) => {
          event.stopPropagation();
          const selected = event.target.files?.[0];
          event.target.value = "";
          if (!selected) return;
          try {
            if (selected.size > 2000000) throw new Error("Too large");
            open(
              parseSubtitles(
                await selected.text(),
                data.track?.language ?? i18n.language.split("-")[0],
              ),
              true,
            );
          } catch {
            setInvalid(true);
          }
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="xs"
        aria-label={t("videoText.import")}
        title={t("videoText.import")}
        disabled={isPending}
        onClick={() => {
          setInvalid(false);
          file.current?.click();
        }}
      >
        <Upload className="size-4" />
        {!data.track && t("videoText.import")}
      </Button>
      {invalid && <span role="alert">{t("videoText.invalid")}</span>}
      {!draft && error}
      {draft && preview && (
        <Dialog
          open
          onOpenChange={(value) => {
            if (!value && !isPending) setDraft(undefined);
          }}
        >
          <DialogContent
            className="not-prose flex max-h-[92dvh] w-[calc(100vw-var(--mds-space-24))] max-w-6xl flex-col gap-0 overflow-hidden rounded-mds-card border-mds-border bg-mds-bg-surface p-0 text-mds-text-body sm:rounded-mds-card"
            onPointerDownOutside={(event) => event.preventDefault()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <div className="min-w-0 shrink-0 space-y-1 border-b border-mds-border py-5 pl-5 pr-12 sm:pl-6">
              <DialogTitle className="font-mds-display text-xl font-semibold leading-7">
                {t("videoText.editor")}
              </DialogTitle>
              <DialogDescription className="truncate text-sm text-mds-text-muted">
                {data.filename ?? videoId}
              </DialogDescription>
            </div>
            {replacing && (
              <div className="flex flex-wrap items-center gap-3 border-b border-mds-border px-5 py-3 sm:px-6">
                <div className={segmentedControlClassName}>
                  {[false, true].map((saved) => (
                    <button
                      key={String(saved)}
                      type="button"
                      aria-pressed={reviewingSaved === saved}
                      className={getSegmentedControlItemClassName(reviewingSaved === saved)}
                      onClick={() => {
                        setShowSaved(saved);
                        selectLanguage("original");
                      }}
                    >
                      {saved ? t("videoText.savedCaptions") : t("videoText.importedCaptions")}
                    </button>
                  ))}
                </div>
                <p className="text-sm text-mds-text-muted">{t("videoText.replaceHint")}</p>
              </div>
            )}
            {data.shared && (
              <p role="status" className="bg-primary-50 px-5 py-3 text-sm text-primary-700 sm:px-6">
                {t("videoText.shared")}
              </p>
            )}
            <div className="grid min-w-0 gap-5 overflow-y-auto p-4 sm:gap-6 sm:p-6 md:grid-cols-2">
              <div className="min-w-0">
                <div className="aspect-video overflow-hidden rounded-mds-field bg-black">
                  <VideoPlayer
                    url={src}
                    provider={provider}
                    autoPlay={false}
                    previewCaptionKey={preview.key}
                    onPreviewCaptionChange={selectLanguage}
                    captions={previewSource}
                    translations={translations}
                    translating={currentDraft && translating}
                    seekTo={seek.seconds}
                    seekRequestId={seek.request}
                    onTimeUpdate={setSeconds}
                    className="size-full"
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
                  {draft.imported && !reviewingSaved ? (
                    <Select
                      value={draft.track.language}
                      onValueChange={(language) =>
                        setDraft({ ...draft, track: { ...draft.track, language } })
                      }
                    >
                      <SelectTrigger
                        size="sm"
                        className="w-auto max-w-full gap-3"
                        aria-label={t("videoText.language")}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[
                          ...new Set([draft.track.language, ...Object.values(SUPPORTED_LANGUAGES)]),
                        ].map((code) => (
                          <SelectItem key={code} value={code}>
                            {captionLabel({ ...draft.track, language: code }, i18n.language)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Select
                      value={preview.key}
                      disabled={choices.length === 1}
                      onValueChange={selectLanguage}
                    >
                      <SelectTrigger
                        size="sm"
                        className="w-auto max-w-full gap-3"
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
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      const anchor = document.createElement("a");
                      anchor.href = URL.createObjectURL(
                        new Blob([toVtt(preview.track)], { type: "text/vtt" }),
                      );
                      anchor.download = `captions-${preview.code}.vtt`;
                      anchor.click();
                      setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
                    }}
                  >
                    <Download className="mr-1 size-4" />
                    {t("videoText.download")}
                  </Button>
                </div>
                {data.canGenerate && (
                  <p className="mt-3 text-xs leading-5 text-mds-text-muted">
                    {t("videoText.translationHint")}
                  </p>
                )}
              </div>
              <div className="min-w-0 space-y-2">
                <TranscriptSearch value={filter} onChange={setFilter} />
                <div className="max-h-[44dvh] overflow-y-auto overscroll-contain">
                  {!preview.track.segments.some((segment) =>
                    segment.text.toLowerCase().includes(filter.toLowerCase()),
                  ) && (
                    <p className="py-6 text-center text-sm text-mds-text-muted">
                      {t("videoText.empty")}
                    </p>
                  )}
                  {preview.track.segments.map((segment, index) => {
                    if (!segment.text.toLowerCase().includes(filter.toLowerCase())) return null;
                    const active =
                      seconds * 1000 >= segment.startMs && seconds * 1000 < segment.endMs;
                    return (
                      <div
                        key={segment.startMs}
                        className={cn(
                          "flex items-start gap-3 border-t border-mds-border p-3 first:border-transparent focus-within:rounded-mds-field-sm focus-within:border-transparent focus-within:outline focus-within:outline-1 focus-within:-outline-offset-1 focus-within:outline-mds-focus-ring [&:focus-within+div]:border-transparent",
                          active && "bg-primary-50",
                        )}
                      >
                        <button
                          type="button"
                          className={cn(
                            timestampClassName,
                            "hover:bg-primary-100",
                            active && "bg-brand text-contrast hover:bg-brand",
                          )}
                          onClick={() =>
                            setSeek({ seconds: segment.startMs / 1000, request: seek.request + 1 })
                          }
                        >
                          {timeLabel(segment.startMs)}
                        </button>
                        <Textarea
                          readOnly={reviewingSaved || isPending || preview.key !== "original"}
                          rows={2}
                          className="min-h-6 min-w-0 resize-y rounded-none border-0 bg-transparent p-0 text-sm leading-6 focus:ring-0 [field-sizing:content] supports-[field-sizing:content]:resize-none"
                          aria-label={timeLabel(segment.startMs)}
                          maxLength={1000}
                          value={segment.text}
                          onChange={(event) => {
                            const segments = draft.track.segments.slice();
                            segments[index] = { ...segment, text: event.target.value };
                            setDraft({ ...draft, track: { ...draft.track, segments } });
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-mds-border p-4 sm:gap-3 sm:px-6">
              {error}
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => setDraft(undefined)}
              >
                {t("videoText.cancel")}
              </Button>
              <Button
                type="button"
                disabled={
                  isPending ||
                  reviewingSaved ||
                  preview.key !== "original" ||
                  draft.track.segments.some((segment) => !segment.text.trim())
                }
                onClick={() =>
                  save(
                    { track: draft.track, revision: draft.revision },
                    { onSuccess: () => setDraft(undefined) },
                  )
                }
              >
                {replacing ? t("videoText.replaceCaptions") : t("videoText.save")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
