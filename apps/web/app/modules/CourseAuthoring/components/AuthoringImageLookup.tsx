import { ArrowUpRight, Info, LoaderCircle, Search, X } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useAuthoringAssetPreviewUrls } from "~/api/queries/useAuthoringAssetPreviewUrls";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "~/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";

import {
  searchCommons,
  verifyCommonsPages,
  downloadCommons,
  creditedFile,
  type CommonsImage,
} from "../commonsImages";
import { listCourseImages, listLessonImages, lessonFile } from "../courseImages";
import { useCourseCover } from "../hooks/useCourseCover";
import { confirmedOriginal, needsPermission } from "../publicGallery";

import type {
  CourseContext,
  ImageLookup,
  PublicImage,
  SourceView,
  AuthoringRequestView,
} from "../courseAuthoring.types";

export const ImageLookupContext = createContext<{
  course: Pick<CourseContext, "courseId" | "language" | "chapters">;
  sessionId?: string;
  web: boolean;
  requests: AuthoringRequestView[];
  sources: SourceView[];
  previewedImages?: { current: Map<string, { lessonId: string; resourceId: string }> };
  galleryReply?: { current: ((instruction: string) => boolean) | null };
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
  previewOnly = false,
  number,
  selected,
}: {
  src: string;
  title: string;
  recommended?: boolean;
  disabled: boolean;
  onSelect: () => void;
  external?: boolean;
  previewOnly?: boolean;
  number?: number;
  selected?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        "group relative flex w-full flex-col overflow-hidden rounded-xl border bg-white text-left transition-colors enabled:hover:border-primary-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 disabled:opacity-60",
        (recommended || selected) && "border-primary-600 ring-2 ring-primary-500",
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
        <span className="block h-5 truncate text-xs font-medium">
          {number && (
            <span
              className={cn(
                "mr-2 rounded px-1",
                selected ? "bg-primary-700 text-white" : "bg-neutral-100",
              )}
            >
              {selected && "✓ "}#{number}
            </span>
          )}
          {recommended && (
            <span className="text-primary-700">{t("courseAuthoring.images.recommended")}</span>
          )}
          {previewOnly && (
            <span className="text-neutral-700">{t("courseAuthoring.images.previewLabel")}</span>
          )}
        </span>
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
  const cover = useCourseCover(
    "scope" in lookup && lookup.scope === "cover" ? courseId : undefined,
  );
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
  const suppliedGallery =
    "query" in lookup && context?.web && lookup.literalQuery ? lookup.gallery : undefined;
  const secondSubject =
    "query" in lookup && lookup.literalQuery && lookup.fallbackCommons && !suppliedGallery?.length
      ? lookup.secondSubject
      : undefined;
  const gallery = secondSubject
    ? allResults.map<PublicImage>((image) => ({
        assetId: "commons-" + image.pageid,
        pageId: image.pageid,
        title: image.title,
        landing: image.source,
        provider: "Commons",
        digest: image.sha1,
        recommended: false,
      }))
    : suppliedGallery;
  const pageIds = suppliedGallery
    ?.flatMap((image) => (image.provider === "Commons" && image.pageId ? [image.pageId] : []))
    .join("|");
  const useFallback = "query" in lookup && lookup.fallbackCommons;
  const confirmSearch = "query" in lookup && lookup.confirmSearch;
  const [previewId, setPreviewId] = useState<string>();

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
  const preview = gallery?.find(
    (image) => image.assetId === previewId && previews.urls[image.assetId],
  );
  const canAttachPublic =
    allResults.length > 0 ||
    gallery?.some(
      (image) =>
        (needsPermission(image) ||
          (image.provider === "Openverse" && image.importId && image.license)) &&
        previews.urls[image.assetId],
    );
  const rankedIds = "query" in lookup ? (lookup.rankedIds ?? []) : [];
  const bestId = rankedIds.find((id) => allResults.some((image) => image.pageid === id));
  const results = gallery && (!useFallback || secondSubject) ? [] : allResults.slice(0, 6);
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
  const statuses = pending
    ?.split(",")
    .map((id) => context?.sources.find((item) => item.id === id)?.status);
  const failed = statuses?.some((status) => status === "failed" || status === "partial");
  const ready = statuses?.every((status) => status === "ready");
  const [numbers, setNumbers] = useState<number[]>([]);
  const [review, setReview] = useState(false);
  const multiple = (gallery?.length ?? 0) > 1;
  const selectedImages = (positions: number[]) =>
    positions.flatMap((position) => gallery?.[position - 1] ?? []);
  const chosen = selectedImages(numbers);
  const canAttach = (selection: typeof chosen) =>
    selection.length > 0 &&
    (!secondSubject || selection.length <= 2) &&
    selection.every((image) =>
      image.provider === "Commons"
        ? allResults.some((file) => file.pageid === image.pageId)
        : Boolean(
            previews.urls[image.assetId] &&
              (needsPermission(image) ||
                (image.provider === "Openverse" && image.importId && image.license)),
          ),
    );
  const available = canAttach(chosen);
  const uploaded = useRef(new Map<string, string>());
  const locked = Boolean(disabled || busy || (pending && !failed));
  const preparing = attaching || Boolean(pending && !failed && !ready);
  const searchByQuery = !pageIds && (pageIds === undefined || useFallback);
  const searching = busy && allowedSearch && searchByQuery && !attaching;
  const loading = busy || cover.loading || previews.loadingAssetIds.length > 0;
  const hasImages = Boolean(
    cover.image || images.length || allResults.length || figureIds.some((id) => previews.urls[id]),
  );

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
          if (!pageIds && !searchByQuery) return;
          if (secondSubject) {
            const searches = await Promise.allSettled(
              [query, secondSubject].map((term) => searchCommons(term, abort.signal)),
            );
            if (abort.signal.aborted) return;
            const combined = new Map<number, CommonsImage>();
            for (const search of searches) {
              if (search.status === "rejected") continue;
              for (const file of search.value.slice(0, 3)) combined.set(file.pageid, file);
            }
            setResults([...combined.values()]);
            setError(searches.every((search) => search.status === "rejected"));
            return;
          }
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
    secondSubject,
    searchByQuery,
  ]);

  useEffect(() => {
    if (!disabled && pending && ready && !sent.current) {
      sent.current = true;
      void submit(pending);
    }
  }, [disabled, pending, ready, submit]);

  const attachSelected = async (selection = chosen) => {
    const signal = controller.current?.signal;
    const sessionId = context?.sessionId;
    if (
      !canAttach(selection) ||
      locked ||
      !signal ||
      signal.aborted ||
      !courseId ||
      !sessionId ||
      !context?.web
    )
      return;
    setReview(false);
    setAttaching(true);
    setBusy(true);
    setError(false);
    try {
      const versions: string[] = [];
      for (const image of selection) {
        signal.throwIfAborted();
        const cached = uploaded.current.get(image.assetId);
        if (
          cached &&
          !context.sources.some(
            (item) => item.id === cached && ["failed", "partial"].includes(item.status),
          )
        ) {
          versions.push(cached);
          continue;
        }
        const file = allResults.find(
          (file) => image.provider === "Commons" && file.pageid === image.pageId,
        );
        const data = file
          ? await creditedFile(file, await downloadCommons(file, signal))
          : await confirmedOriginal(image, courseId, sessionId, signal);
        signal.throwIfAborted();
        const id = await context.upload(data);
        uploaded.current.set(image.assetId, id);
        versions.push(id);
      }
      signal.throwIfAborted();
      sent.current = false;
      setPending([...new Set(versions)].join(","));
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) {
        setBusy(false);
        setAttaching(false);
      }
    }
  };

  const confirmSelection = (selection: typeof chosen) => {
    if (selection.some((item) => item.provider !== "Commons")) setReview(true);
    else void attachSelected(selection);
  };

  // Only a mounted picker can consume a numbered reply. All other messages stay in chat.
  useEffect(() => {
    const reply = context?.galleryReply;
    if (!reply || !multiple || locked || review) return;
    const handle = (instruction: string) => {
      const positions = imageNumbers(instruction, gallery?.length ?? 0);
      const selection = selectedImages(positions);
      if (!canAttach(selection)) return false;
      setNumbers(positions);
      confirmSelection(selection);
      return true;
    };
    reply.current = handle;
    return () => {
      if (reply.current === handle) reply.current = null;
    };
  });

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

  // Only inspect the exact resource that loaded in this chat. A fresh scoped
  // lesson read must still resolve to that single image before sending pixels.
  const inspectionStarted = useRef(false);
  const inspectionPart = "inspectPreviewPartId" in lookup ? lookup.inspectPreviewPartId : undefined;
  useEffect(() => {
    if (!inspectionPart || inspectionStarted.current || locked || error || !allowedLesson) return;
    const displayed = context?.previewedImages?.current.get(inspectionPart);
    const image = images[0];
    if (
      !image ||
      images.length !== 1 ||
      displayed?.lessonId !== lessonId ||
      displayed.resourceId !== image.id
    )
      return;
    inspectionStarted.current = true;
    void attach((signal) => lessonFile(image.id, signal));
  });

  return (
    <div className="w-full space-y-2" aria-busy={loading || preparing}>
      {preview && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setPreviewId(undefined);
          }}
        >
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogTitle className="break-words pr-6">{preview.title}</DialogTitle>
            <img
              className="max-h-[55vh] w-full object-contain"
              src={previews.urls[preview.assetId]}
              alt={preview.title}
            />
            <DialogDescription>
              {needsPermission(preview)
                ? t("courseAuthoring.images.permissionNotice")
                : t("courseAuthoring.images.previewOnly")}
            </DialogDescription>
            <a
              className="inline-flex items-center gap-1 text-sm text-primary-700 underline"
              href={preview.landing}
              target="_blank"
              rel="noreferrer"
            >
              {new URL(preview.landing).hostname}
              <ArrowUpRight aria-hidden className="size-4" />
            </a>
            {needsPermission(preview) && courseId && context?.sessionId && (
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setPreviewId(undefined)}>
                  {t("common.button.cancel")}
                </Button>
                <Button
                  type="button"
                  className="h-auto whitespace-normal"
                  disabled={locked}
                  onClick={() => {
                    const sessionId = context.sessionId;
                    if (!sessionId || !context.web || locked) return;
                    setPreviewId(undefined);
                    void attach((signal) =>
                      confirmedOriginal(preview, courseId, sessionId, signal),
                    );
                  }}
                >
                  {t("courseAuthoring.images.permissionConfirm")}
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}
      <div className="flex items-center justify-between gap-2">
        {prompt && (canAttachPublic || images.length > 0 || figures.length > 0) && (
          <p className="text-sm">{prompt}</p>
        )}
        <button
          type="button"
          className="ml-auto rounded-full p-2 text-neutral-600 hover:bg-neutral-100"
          aria-label={t("courseAuthoring.conversation.skip")}
          disabled={disabled || busy}
          onClick={() => void submit("skip")}
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      {!busy && gallery?.some((image) => previews.urls[image.assetId]) && !canAttachPublic && (
        <p className="text-sm">{t("courseAuthoring.images.previewOnly")}</p>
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
      {(preparing || (searching && !hasImages)) && (
        <div role="status" className="flex items-center gap-2 py-2 text-sm text-neutral-600">
          <LoaderCircle aria-hidden className="size-4 text-primary-600 motion-safe:animate-spin" />
          {preparing ? t("courseAuthoring.images.preparing") : t("courseAuthoring.images.loading")}
        </div>
      )}
      {loading && !hasImages && !preparing && !searching && (
        <Skeleton
          className="h-32 w-44 max-w-full rounded-lg motion-reduce:animate-none"
          role="status"
          aria-label={t("common.button.loading")}
        />
      )}
      {(error || cover.failed || failed || previews.failedAssetIds.length > 0) && (
        <p role="alert">{t("courseAuthoring.images.failed")}</p>
      )}
      {!loading &&
        !preparing &&
        !("scope" in lookup) &&
        !error &&
        !gallery?.some(
          (image) =>
            image.provider !== "Commons" || allResults.some((file) => file.pageid === image.pageId),
        ) &&
        !figures.length &&
        !images.length &&
        !results.length &&
        (!web || allowedSearch) && <p role="status">{t("courseAuthoring.images.empty")}</p>}
      {pending && ready && (
        <Button type="button" disabled={disabled} onClick={() => void submit(pending)}>
          {t("courseAuthoring.images.attach")}
        </Button>
      )}
      {cover.image && (
        <div className="max-w-xs">
          <ImageChoice
            src={cover.image.url}
            title={t("adminCourseView.settings.field.thumbnail")}
            disabled={locked}
            onSelect={() => {
              const file = cover.image?.file;
              if (file) void attach(async () => file);
            }}
          />
        </div>
      )}
      {(Boolean(gallery?.length) ||
        images.length > 0 ||
        figures.length > 0 ||
        results.length > 0) && (
        // Center only the grid in the scroll viewport. The message body starts after a 2.5rem avatar and 0.75rem gap.
        <div className="relative left-[calc(50%-1.625rem)] grid w-[min(100cqw,90rem)] -translate-x-1/2 grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-3 p-1">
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
          {gallery?.map((image, index) => {
            const commons =
              image.provider === "Commons"
                ? allResults.find((file) => file.pageid === image.pageId)
                : undefined;
            const src = commons?.preview ?? previews.urls[image.assetId];
            if (!src) return null;
            const importable = image.provider === "Openverse" && image.importId && image.license;
            const manual = needsPermission(image);
            const source = commons?.source ?? image.landing;
            const label = commons?.title ?? image.title;
            const license = commons?.license ?? image.license;
            const artist = commons?.artist ?? image.creator;
            return (
              <div key={image.assetId} className="min-w-0 space-y-1">
                <ImageChoice
                  src={src}
                  title={label}
                  number={multiple ? index + 1 : undefined}
                  selected={multiple ? numbers.includes(index + 1) : undefined}
                  external={Boolean(commons)}
                  recommended={
                    Boolean(commons || importable || (manual && image.importId)) &&
                    image.recommended
                  }
                  previewOnly={Boolean(canAttachPublic) && !commons && !importable && !manual}
                  disabled={
                    locked ||
                    Boolean(secondSubject && numbers.length >= 2 && !numbers.includes(index + 1))
                  }
                  onSelect={() => {
                    if (multiple && (commons || importable || manual)) {
                      const number = index + 1;
                      setNumbers(
                        numbers.includes(number)
                          ? numbers.filter((value) => value !== number)
                          : [...numbers, number],
                      );
                      return;
                    }
                    if (commons)
                      void attach(async (signal) =>
                        creditedFile(commons, await downloadCommons(commons, signal)),
                      );
                    else if (importable) setConfirmId(image.assetId);
                    else setPreviewId(image.assetId);
                  }}
                />
                <div className="flex items-center px-1 text-xs">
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
                        {license ||
                          (manual
                            ? t("courseAuthoring.images.permissionNotice")
                            : t("courseAuthoring.images.previewLabel"))}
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
      {multiple && chosen.length > 0 && (!pending || failed) && (
        <div className="flex justify-end">
          <Button
            type="button"
            disabled={!available || locked}
            onClick={() => confirmSelection(chosen)}
          >
            {t("courseAuthoring.images.attach")} ({chosen.length})
          </Button>
        </div>
      )}
      {review && (
        <Dialog open onOpenChange={setReview}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogTitle>{t("courseAuthoring.images.review")}</DialogTitle>
            <DialogDescription>{t("courseAuthoring.images.reviewNotice")}</DialogDescription>
            {chosen
              .filter((item) => item.provider !== "Commons")
              .map((item) => (
                <div key={item.assetId} className="flex items-center gap-3">
                  <img
                    className="size-24 object-contain"
                    src={previews.urls[item.assetId]}
                    alt={item.title}
                  />
                  <a
                    className="break-words text-sm text-primary-700 underline"
                    href={item.landing}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {item.title} · {new URL(item.landing).hostname} {item.license}
                  </a>
                </div>
              ))}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setReview(false)}>
                {t("common.button.cancel")}
              </Button>
              <Button
                type="button"
                disabled={locked || !available}
                onClick={() => void attachSelected()}
              >
                {t("courseAuthoring.images.confirmRights")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/** Only accept explicit gallery numbers. Never infer consent from descriptive text. */
export function imageNumbers(text: string, count: number) {
  const numbers = text
    .trim()
    .replace(/^(?:use(?: images?)?|u[żz]yj(?: grafik)?)\s+/iu, "")
    .replace(/[.!]$/, "");
  if (!/^#?\d+(?:(?:\s*,\s*|\s+(?:(?:and|i|und|et|y|ir|a)\s+)?)#?\d+)*$/iu.test(numbers)) return [];
  const values = (numbers.match(/\d+/g) ?? []).map(Number);
  if (
    !values.length ||
    values.length > 12 ||
    values.some((value) => !Number.isInteger(value) || value < 1 || value > count)
  )
    return [];
  return [...new Set(values)];
}

/** Closed questions retain results but never renew an expired preview or import permission. */
export function AuthoringImageHistory({ images }: { images: PublicImage[] }) {
  const context = useContext(ImageLookupContext);
  const ids = images.map((image) => image.assetId);
  const previews = useAuthoringAssetPreviewUrls({
    courseId: context?.course.courseId ?? "",
    sessionId: context?.sessionId,
    assetIds: ids,
    readyAssetIds: ids,
    cacheOnly: true,
  });
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {images.map((image) => (
        <li key={image.assetId} className="min-w-0">
          <a
            href={image.landing}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-lg border border-neutral-200 hover:border-primary-500 focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            {previews.urls[image.assetId] && (
              <img
                className="h-28 w-full rounded-t-lg bg-neutral-50 object-contain"
                src={previews.urls[image.assetId]}
                alt=""
              />
            )}
            <span className="block p-2">
              <span className="line-clamp-2 min-h-10 break-words">{image.title}</span>
              <span className="flex items-center gap-1 text-xs text-neutral-600">
                <span className="truncate">{new URL(image.landing).hostname}</span>
                <ArrowUpRight aria-hidden className="size-3 shrink-0" />
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
