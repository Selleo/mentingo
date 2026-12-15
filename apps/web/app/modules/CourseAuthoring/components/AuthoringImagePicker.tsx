import { ArrowLeft, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";

import { searchCommons, downloadCommons, creditedFile, type CommonsImage } from "../commonsImages";
import { listLessonImages, lessonFile } from "../courseImages";

import type { CourseContext } from "../courseAuthoring.types";

type Props = {
  course: Pick<CourseContext, "chapters"> & Partial<Pick<CourseContext, "courseId" | "language">>;
  web: boolean;
  articles?: string[];
  disabled: boolean;
  back: () => void;
  upload: (file: File) => void | Promise<void | string>;
};

export function AuthoringImagePicker({ course, web, disabled, back, upload, articles }: Props) {
  const { t } = useTranslation();
  const lessons = course.chapters.flatMap((chapter) =>
    chapter.lessons
      .filter((lesson) => lesson.lessonType === "content")
      .map((lesson) => ({ id: lesson.id, title: chapter.title + " / " + lesson.title })),
  );
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState("");
  const [images, setImages] = useState<Awaited<ReturnType<typeof listLessonImages>>>([]);
  const [results, setResults] = useState<CommonsImage[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const run = async (action: (signal: AbortSignal, loaded: () => void) => Promise<void>) => {
    pending.current?.abort();
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setMessage("");
    const timer = setTimeout(() => {
      if (request.signal.aborted || pending.current !== request) return;
      request.abort();
      setBusy(false);
      setMessage(t("courseAuthoring.images.failed"));
    }, 30000);
    try {
      await action(request.signal, () => clearTimeout(timer));
    } catch {
      if (!request.signal.aborted) setMessage(t("courseAuthoring.images.failed"));
    } finally {
      clearTimeout(timer);
      if (!request.signal.aborted) setBusy(false);
    }
  };
  const browse = (id: string) => {
    setSelected(id);
    setImages([]);
    setResults([]);
    if (!id) return;
    void run(async (signal) => {
      if (!course.courseId || !course.language) return;
      const items = await listLessonImages(course.courseId, course.language, id, signal);
      setImages(items);
      if (!items.length) setMessage(t("courseAuthoring.images.empty"));
    });
  };
  const search = (value = term) => {
    if (!value.trim() || !web || busy || disabled) return;
    setSelected("");
    setImages([]);
    setResults([]);
    void run(async (signal) => {
      const items = await searchCommons(value, signal);
      setResults(items);
      if (!items.length) setMessage(t("courseAuthoring.images.empty"));
    });
  };
  const attach = (load: (signal: AbortSignal) => Promise<File>) =>
    void run(async (signal, loaded) => {
      const file = await load(signal);
      signal.throwIfAborted();
      loaded();
      await upload(file);
      if (!signal.aborted) back();
    });
  return (
    <div className="max-h-[min(60vh,480px)] space-y-3 overflow-y-auto p-3" aria-busy={busy}>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("courseAuthoring.tools.open")}
          onClick={back}
        >
          <ArrowLeft className="size-4" />
        </Button>
        <h3 className="text-sm font-semibold">{t("courseAuthoring.images.title")}</h3>
      </div>
      {course.courseId && lessons.length > 0 && (
        <select
          className="w-full rounded-lg border p-2 text-sm"
          disabled={busy || disabled}
          aria-label={t("courseAuthoring.images.lesson")}
          value={selected}
          onChange={(event) => browse(event.target.value)}
        >
          <option value="">{t("courseAuthoring.images.lesson")}</option>
          {lessons.map((lesson) => (
            <option key={lesson.id} value={lesson.id}>
              {lesson.title}
            </option>
          ))}
        </select>
      )}
      {web && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              value={term}
              maxLength={240}
              placeholder={t("courseAuthoring.images.search")}
              aria-label={t("courseAuthoring.images.search")}
              onChange={(event) => setTerm(event.target.value)}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Enter") {
                  event.preventDefault();
                  search();
                }
              }}
            />
            <Button
              type="button"
              size="icon"
              disabled={busy || disabled || !term.trim()}
              onClick={() => search()}
              aria-label={t("courseAuthoring.tools.webSearch")}
            >
              <Search className="size-4" />
            </Button>
          </div>
          {articles?.map((article) => (
            <button
              type="button"
              className="block max-w-full truncate text-left text-xs text-primary-700 underline"
              key={article}
              disabled={disabled || busy}
              onClick={() => {
                setTerm(article);
                search(article);
              }}
            >
              {article}
            </button>
          ))}
          <p className="text-xs text-neutral-600">{t("courseAuthoring.images.review")}</p>
        </div>
      )}
      {busy && (
        <p role="status" className="text-xs">
          {t("courseAuthoring.images.loading")}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {images.map((image, index) => (
        <button
          type="button"
          key={image.id}
          disabled={disabled || busy}
          className="flex w-full items-center gap-3 rounded-lg border p-2 text-left text-xs hover:bg-primary-50"
          onClick={() => attach((signal) => lessonFile(image.id, signal))}
        >
          <img loading="lazy" src={image.url} className="h-20 w-28 object-contain" alt="" />
          <span>
            {image.title || "#" + (index + 1)} · {t("courseAuthoring.images.attach")}
          </span>
        </button>
      ))}
      {web &&
        results.map((image) => (
          <div key={image.pageid} className="flex items-center gap-3 rounded-lg border p-2 text-xs">
            <img
              src={image.preview}
              loading="lazy"
              referrerPolicy="no-referrer"
              crossOrigin="anonymous"
              alt=""
              className="h-20 w-24 object-contain"
            />
            <div className="min-w-0 flex-1 break-words">
              <a
                className="font-medium underline"
                href={image.source}
                target="_blank"
                rel="noreferrer"
              >
                {image.title}
              </a>
              <p>{image.artist}</p>
              <p>{image.license}</p>
            </div>
            <Button
              type="button"
              disabled={busy || disabled}
              size="sm"
              onClick={() =>
                attach(async (signal) => creditedFile(image, await downloadCommons(image, signal)))
              }
            >
              {t("courseAuthoring.images.attach")}
            </Button>
          </div>
        ))}
    </div>
  );
}
