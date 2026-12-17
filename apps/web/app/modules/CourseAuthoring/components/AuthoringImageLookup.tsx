import { ArrowUpRight, Info, LoaderCircle, Search } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useAuthoringAssetPreviewUrls } from "~/api/queries/useAuthoringAssetPreviewUrls";
import { Button } from "~/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { cn } from "~/lib/utils";

import {
  searchCommons,
  verifyCommonsPages,
  downloadCommons,
  creditedFile,
  type CommonsImage,
} from "../commonsImages";
import { listCourseImages, listLessonImages, lessonFile } from "../courseImages";
import { confirmedOriginal } from "../publicGallery";

import type {
  CourseContext,
  ImageLookup,
  SourceView,
  AuthoringRequestView,
} from "../courseAuthoring.types";

export const ImageLookupContext = createContext<{
  course: Pick<CourseContext, "courseId" | "language" | "chapters">;
  sessionId?: string;
  web: boolean;
  requests: AuthoringRequestView[];
  sources: SourceView[];
  upload: (file: File) => Promise<string>;
} | null>(null);

type Props = {
  lookup: ImageLookup;
  requestId: string | null;
  disabled: boolean;
  prompt?: string;
  submit: (answer: string) => Promise<void>;
};

/** Recommend only a unique title match. Search order alone is not evidence of fit. */
export function matchingImage(query: string, titles: string[]) {
  const tokens = (value: string) => value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const wanted = new Set(tokens(query));
  if (!wanted.size) return -1;
  const matches = titles.flatMap((title, index) => {
    const words = new Set(tokens(title));
    return [...wanted].every((word) => words.has(word)) ? [index] : [];
  });
  return matches.length === 1 ? matches[0] : -1;
}

function ImageChoice({
  src,
  title,
  recommended,
  disabled,
  onSelect,
  external = false,
}: {
  src: string;
  title: string;
  recommended?: boolean;
  disabled: boolean;
  onSelect: () => void;
  external?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      disabled={disabled}
      className={cn(
        "group relative flex w-full flex-col overflow-hidden rounded-xl border bg-white text-left transition-colors enabled:hover:border-primary-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 disabled:opacity-60",
        recommended && "border-primary-600 ring-2 ring-primary-500",
      )}
      onClick={onSelect}
    >
      <img
        src={src}
        loading="lazy"
        referrerPolicy="no-referrer"
        crossOrigin={external ? "anonymous" : undefined}
        alt=""
        className="aspect-[4/3] w-full shrink-0 bg-neutral-50 object-contain"
      />
      <span className="w-full px-3 py-2 text-xs">
        {recommended && (
          <span className="absolute left-2 top-2 rounded-md bg-primary-600 px-2 py-1 font-semibold text-white">
            {t("courseAuthoring.images.recommended")}
          </span>
        )}
        <span title={title} className="line-clamp-2 h-8 break-words leading-4">
          {title}
        </span>
      </span>
    </button>
  );
}

export function AuthoringImageLookup({ lookup, requestId, disabled, submit, prompt }: Props) {
  const { t } = useTranslation();
  const context = useContext(ImageLookupContext);
  const [images, setImages] = useState<Awaited<ReturnType<typeof listLessonImages>>>([]);
  const [allResults, setResults] = useState<CommonsImage[]>([]);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState<string>();
  const controller = useRef<AbortController | null>(null);
  const sent = useRef(false);
  const query = "query" in lookup ? lookup.query : "";
  const lessonId = "lessonId" in lookup ? lookup.lessonId : "";
  const courseId = context?.course.courseId;
  const language = context?.course.language;
  const allowedLesson = context?.course.chapters.some((chapter) =>
    chapter.lessons.some((lesson) => lesson.id === lessonId && lesson.lessonType === "content"),
  );
  const scope = "lessonIds" in lookup ? new Set(lookup.lessonIds) : undefined;
  const scopedIds = scope
    ? context?.course.chapters
        .flatMap((chapter) =>
          chapter.lessons
            .filter((lesson) => lesson.lessonType === "content" && scope.has(lesson.id))
            .map((lesson) => lesson.id),
        )
        .join(",")
    : "";
  const figures = "figures" in lookup ? lookup.figures : [];
  const gallery =
    "query" in lookup && context?.web && lookup.literalQuery ? lookup.gallery : undefined;
  const pageIds = gallery
    ?.flatMap((image) => (image.provider === "Commons" && image.pageId ? [image.pageId] : []))
    .join("|");
  const useFallback = "query" in lookup && lookup.fallbackCommons;
  const confirmSearch = "query" in lookup && lookup.confirmSearch;
  const [confirmId, setConfirmId] = useState<string>();
  const figureIds = [
    ...figures.map((figure) => figure.sectionId),
    ...(gallery ?? [])
      .filter((image) => image.provider !== "Commons")
      .map((image) => image.assetId),
  ];
  const previews = useAuthoringAssetPreviewUrls({
    courseId: courseId ?? "",
    sessionId: context?.sessionId,
    assetIds: figureIds,
    readyAssetIds: figureIds,
  });
  const rankedIds = "query" in lookup ? (lookup.rankedIds ?? []) : [];
  const bestId = rankedIds.find((id) => allResults.some((image) => image.pageid === id));
  const results = gallery && !useFallback ? [] : allResults.slice(0, 6);
  const best = allResults.find((image) => image.pageid === bestId);
  if (!gallery && best && !results.includes(best)) results.splice(5, 1, best);
  let recommended = -1;
  if (bestId !== undefined) recommended = results.findIndex((image) => image.pageid === bestId);
  else if (!gallery && !("query" in lookup && lookup.rankedIds))
    recommended = matchingImage(
      query,
      results.map((image) => image.title),
    );
  const web = Boolean(query && context?.web);
  const instruction = context?.requests.find((item) => item.requestId === requestId)?.instruction;
  // A model-composed query may contain private context. Show it before sending it to public indexes.
  const allowedSearch =
    web &&
    !confirmSearch &&
    (approved ||
      ("query" in lookup && lookup.literalQuery) ||
      Boolean(instruction?.includes(query)));
  const source = context?.sources.find((item) => item.id === pending);
  const failed = source && ["failed", "partial"].includes(source.status);
  const locked = Boolean(disabled || busy || (pending && !failed));

  useEffect(() => {
    const abort = new AbortController();
    controller.current = abort;
    const load = async () => {
      setImages([]);
      setResults([]);
      setError(false);
      if (!allowedSearch && !allowedLesson && !scopedIds) {
        setBusy(false);
        return;
      }
      setBusy(true);
      try {
        if (allowedSearch) {
          if (pageIds === "" && !useFallback) return;
          const found = pageIds
            ? await verifyCommonsPages(pageIds, abort.signal)
            : await searchCommons(query, abort.signal);
          if (!abort.signal.aborted) setResults(found);
        } else if (courseId && language && scopedIds) {
          const found = await listCourseImages(
            courseId,
            language,
            scopedIds.split(","),
            abort.signal,
          );
          if (!abort.signal.aborted) setImages(found);
        } else if (courseId && language && lessonId) {
          const found = await listLessonImages(courseId, language, lessonId, abort.signal);
          if (!abort.signal.aborted) setImages(found);
        }
      } catch {
        if (!abort.signal.aborted) setError(true);
      } finally {
        if (!abort.signal.aborted) setBusy(false);
      }
    };
    void load();
    return () => abort.abort();
  }, [
    allowedLesson,
    allowedSearch,
    courseId,
    language,
    lessonId,
    query,
    scopedIds,
    pageIds,
    useFallback,
  ]);

  useEffect(() => {
    if (!disabled && pending && source?.status === "ready" && !sent.current) {
      sent.current = true;
      void submit(pending);
    }
  }, [disabled, pending, source?.status, submit]);

  const attach = async (load: (signal: AbortSignal) => Promise<File>) => {
    const signal = controller.current?.signal;
    if (!context || locked || !signal || signal.aborted) return;
    setBusy(true);
    setAttaching(true);
    setError(false);
    try {
      const file = await load(signal);
      signal.throwIfAborted();
      const version = await context.upload(file);
      sent.current = false;
      if (!signal.aborted) setPending(version);
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      setAttaching(false);
      if (!signal.aborted) setBusy(false);
    }
  };

  return (
    <div className="max-h-[65vh] w-full space-y-2 overflow-auto p-1" aria-busy={busy}>
      {prompt &&
        (gallery?.length || results.length > 0 || images.length > 0 || figures.length > 0) && (
          <p className="text-sm">{prompt}</p>
        )}
      {web && !allowedSearch && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border p-3">
          <div className="min-w-0 flex-1 basis-40">
            <p className="text-xs text-neutral-600">{t("courseAuthoring.images.confirmQuery")}</p>
            <p className="break-words font-medium">{query}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => {
              if (confirmSearch) void submit("search");
              else setApproved(true);
            }}
          >
            <Search aria-hidden className="mr-1.5 size-4" />
            {t("courseAuthoring.images.searchImages")}
          </Button>
        </div>
      )}
      {(busy ||
        previews.loadingAssetIds.length > 0 ||
        (pending && !failed && source?.status !== "ready")) && (
        <div role="status" className="flex items-center gap-2 py-2 text-sm text-neutral-600">
          <LoaderCircle aria-hidden className="size-4 text-primary-600 motion-safe:animate-spin" />
          {attaching || pending
            ? t("courseAuthoring.images.preparing")
            : t("courseAuthoring.images.loading")}
        </div>
      )}
      {(error || failed || previews.failedAssetIds.length > 0) && (
        <p role="alert">{t("courseAuthoring.images.failed")}</p>
      )}
      {!busy &&
        !error &&
        !gallery?.some(
          (image) =>
            image.provider !== "Commons" || allResults.some((file) => file.pageid === image.pageId),
        ) &&
        !figures.length &&
        !images.length &&
        !results.length &&
        (!web || allowedSearch) && <p role="status">{t("courseAuthoring.images.empty")}</p>}
      {pending && source?.status === "ready" && (
        <Button type="button" disabled={disabled} onClick={() => void submit(pending)}>
          {t("courseAuthoring.images.attach")}
        </Button>
      )}
      {(Boolean(gallery?.length) ||
        images.length > 0 ||
        figures.length > 0 ||
        results.length > 0) && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-3 p-1">
          {images.map((image, index) => (
            <ImageChoice
              key={image.id}
              src={image.url}
              title={image.title || "#" + (index + 1)}
              disabled={locked}
              onSelect={() => void attach((signal) => lessonFile(image.id, signal))}
            />
          ))}
          {figures.map(
            (figure) =>
              previews.urls[figure.sectionId] && (
                <ImageChoice
                  key={figure.sectionId}
                  src={previews.urls[figure.sectionId]}
                  title={figure.title}
                  recommended={figure.recommended}
                  disabled={locked}
                  onSelect={() => void submit(figure.sectionId)}
                />
              ),
          )}
          {gallery?.map((image) => {
            const commons =
              image.provider === "Commons"
                ? allResults.find((file) => file.pageid === image.pageId)
                : undefined;
            const src = commons?.preview ?? previews.urls[image.assetId];
            if (!src) return null;
            const importable = image.provider === "Openverse" && image.importId && image.license;
            const source = commons?.source ?? image.landing;
            const label = commons?.title ?? image.title;
            const license = commons?.license ?? image.license;
            const artist = commons?.artist ?? image.creator;
            return (
              <div key={image.assetId} className="min-w-0 space-y-1">
                {commons || importable ? (
                  <ImageChoice
                    src={src}
                    title={label}
                    external={Boolean(commons)}
                    recommended={image.recommended}
                    disabled={locked}
                    onSelect={() => {
                      if (commons)
                        void attach(async (signal) =>
                          creditedFile(commons, await downloadCommons(commons, signal)),
                        );
                      else setConfirmId(image.assetId);
                    }}
                  />
                ) : (
                  <a
                    href={source}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(
                      "relative flex w-full flex-col overflow-hidden rounded-xl border bg-white focus-visible:ring-2",
                      image.recommended && "ring-2 ring-primary-500",
                    )}
                  >
                    <div className="relative w-full">
                      <img
                        src={src}
                        loading="lazy"
                        alt=""
                        className="aspect-[4/3] w-full bg-neutral-50 object-contain"
                      />
                      <span
                        title={t("courseAuthoring.images.previewOnly")}
                        className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-xs text-white"
                      >
                        {t("courseAuthoring.images.previewLabel")}
                      </span>
                    </div>
                    {image.recommended && (
                      <span className="absolute left-2 top-2 rounded-md bg-primary-600 px-2 py-1 text-xs text-white">
                        {t("courseAuthoring.images.recommended")}
                      </span>
                    )}
                    <span className="px-3 py-2 text-xs">
                      <span className="line-clamp-2 h-8 break-words leading-4">{label}</span>
                    </span>
                  </a>
                )}
                <div className="flex items-center justify-between gap-1 px-1 text-xs">
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="flex min-h-8 min-w-0 items-center gap-1 text-neutral-600 hover:underline"
                      >
                        <span className="truncate">{license || new URL(source).hostname}</span>
                        <Info aria-hidden className="size-3.5 shrink-0" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="space-y-1 p-3 text-sm">
                      <p className="break-words">
                        {license || t("courseAuthoring.images.previewOnly")}
                      </p>
                      {artist && <p className="break-words text-neutral-600">{artist}</p>}
                      <a
                        className="inline-flex max-w-full items-center gap-1 text-primary-700 underline"
                        href={source}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <span className="truncate">{new URL(source).hostname}</span>
                        <ArrowUpRight aria-hidden className="size-4 shrink-0" />
                      </a>
                    </PopoverContent>
                  </Popover>
                  {image.similar && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          disabled={locked}
                          aria-label={t("courseAuthoring.images.similar")}
                          className="flex min-h-8 shrink-0 items-center gap-1 rounded-md px-1.5 font-medium text-primary-700 hover:bg-primary-50 disabled:opacity-50"
                        >
                          <Search aria-hidden className="size-3.5" />
                          {t("courseAuthoring.images.similarShort")}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="space-y-2 p-3">
                        <p className="text-xs text-neutral-600">
                          {t("courseAuthoring.images.confirmQuery")}
                        </p>
                        <p className="break-words text-sm font-medium">{image.similar}</p>
                        <Button
                          type="button"
                          size="sm"
                          disabled={locked}
                          onClick={() => void submit("similar:" + image.assetId)}
                        >
                          {t("courseAuthoring.images.searchImages")}
                        </Button>
                      </PopoverContent>
                    </Popover>
                  )}
                </div>
                {confirmId === image.assetId && importable && courseId && context?.sessionId && (
                  <Button
                    type="button"
                    className="h-auto whitespace-normal"
                    size="sm"
                    disabled={locked}
                    onClick={() => {
                      const sessionId = context.sessionId;
                      if (sessionId)
                        void attach((signal) =>
                          confirmedOriginal(image, courseId, sessionId, signal),
                        );
                    }}
                  >
                    {t("courseAuthoring.images.confirmRights")}
                  </Button>
                )}
              </div>
            );
          })}
          {web &&
            results.map((image, index) => (
              <div className="min-w-0 space-y-1" key={image.pageid}>
                <ImageChoice
                  external
                  src={image.preview}
                  title={image.title}
                  recommended={index === recommended}
                  disabled={locked}
                  onSelect={() =>
                    void attach(async (signal) =>
                      creditedFile(image, await downloadCommons(image, signal)),
                    )
                  }
                />
                <details className="px-2 text-xs text-neutral-600">
                  <summary className="cursor-pointer">{image.license}</summary>
                  <p className="break-words">{image.artist}</p>
                  <a href={image.source} target="_blank" rel="noreferrer" className="underline">
                    Wikimedia Commons ↗
                  </a>
                </details>
              </div>
            ))}
        </div>
      )}
      <Button
        type="button"
        variant="ghost"
        disabled={disabled || busy}
        onClick={() => void submit("skip")}
      >
        {t("courseAuthoring.conversation.skip")}
      </Button>
    </div>
  );
}
