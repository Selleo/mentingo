import { useQuery } from "@tanstack/react-query";
import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";

import { useAuthoringAssetPreviewUrls } from "~/api/queries/useAuthoringAssetPreviewUrls";
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog";
import { Skeleton } from "~/components/ui/skeleton";

import { AUTHORING_TASK_STATUS } from "../courseAuthoring.constants";
import { listCourseImages } from "../courseImages";
import { useCourseCover } from "../hooks/useCourseCover";

import { ImageLookupContext } from "./AuthoringImageLookup";

import type { AssetTaskView, AssistantMessageView } from "../courseAuthoring.types";

/** The proposal already shows its cover. Explicit chat previews still use all assets. */
export function completedCoverTaskIds(tasks: AssetTaskView[], coverIds: ReadonlySet<string>) {
  return new Set(
    tasks
      .filter(
        ({ request, ready, status }) =>
          ready &&
          status === AUTHORING_TASK_STATUS.SUCCEEDED &&
          request.purpose === "thumbnail" &&
          coverIds.has(request.assetId),
      )
      .map(({ taskId }) => taskId),
  );
}

export function readyPictures(tasks: AssetTaskView[], omitted: string[]) {
  return tasks
    .filter(
      ({ ready, status, request }) =>
        ready &&
        status === AUTHORING_TASK_STATUS.SUCCEEDED &&
        request.purpose !== "podcast" &&
        !omitted.includes(request.assetId),
    )
    .map(({ request }) => request);
}

type Props = {
  partId?: string;
  pictures: ReturnType<typeof readyPictures>;
  preview?: AssistantMessageView["imagePreview"];
};

export function AuthoringImagePreviews({ pictures, preview, partId }: Props) {
  const { t } = useTranslation();
  const context = useContext(ImageLookupContext);
  const [active, setActive] = useState<string>();
  const [limit, setLimit] = useState(6);
  const course = context?.course;
  const cover = useCourseCover(preview?.cover ? course?.courseId : undefined);
  const permitted = new Set(preview?.lessonIds);
  const lessonIds =
    course?.chapters.flatMap(({ lessons }) =>
      lessons
        .filter((lesson) => lesson.lessonType === "content" && permitted.has(lesson.id))
        .map((lesson) => lesson.id),
    ) ?? [];
  const lessons = useQuery({
    queryKey: [
      "course-authoring",
      course?.courseId,
      context?.sessionId,
      "inline-images",
      course?.language,
      lessonIds,
    ],
    enabled: lessonIds.length > 0,
    queryFn: ({ signal }) =>
      course ? listCourseImages(course.courseId, course.language, lessonIds, signal) : [],
  });
  const generated = preview
    ? pictures.filter((item) => preview.assetIds.includes(item.assetId))
    : pictures;
  const selected = preview?.sourceVersionIds?.length
    ? preview.sourceVersionIds.flatMap((id) => {
        const source = context?.sources.find(
          (item) =>
            item.id === id && item.status === "ready" && item.mediaType?.startsWith("image/"),
        );
        return source ? [{ assetId: id, altText: source.name }] : [];
      })
    : generated;
  const assetIds = selected.slice(0, limit).map((item) => item.assetId);
  const assets = useAuthoringAssetPreviewUrls({
    courseId: course?.courseId ?? "",
    sessionId: context?.sessionId,
    assetIds,
    readyAssetIds: assetIds,
  });
  const items = [
    ...(cover.image
      ? [
          {
            id: "cover",
            url: cover.image.url,
            title: t("adminCourseView.settings.field.thumbnail"),
          },
        ]
      : []),
    ...selected
      .slice(0, limit)
      .map((item) => ({ id: item.assetId, url: assets.urls[item.assetId], title: item.altText })),
    ...(lessons.data ?? []).slice(0, limit),
  ].filter((item) => item.url);
  const current = items.find((item) => item.id === active);
  const loading = cover.loading || lessons.isLoading || assets.loadingAssetIds.length > 0;
  const failed = cover.failed || lessons.isError || assets.failedAssetIds.length > 0;
  return (
    <div className="flex flex-wrap gap-2 py-2" aria-busy={loading}>
      {items.map(({ id, url, title }, index) => (
        <button
          type="button"
          className="rounded-lg border bg-neutral-50 focus-visible:ring-2 focus-visible:ring-primary-500"
          key={id}
          onClick={() => setActive(id)}
        >
          <img
            className="h-32 w-44 max-w-full rounded-lg object-contain"
            loading="lazy"
            onLoad={() => {
              const lessonId = lessonIds[0];
              if (
                partId &&
                lessonId &&
                lessonIds.length === 1 &&
                lessons.data?.length === 1 &&
                lessons.data[0]?.id === id
              ) {
                context?.previewedImages?.current.set(partId, { lessonId, resourceId: id });
              }
            }}
            src={url}
            alt={title || "#" + (index + 1)}
          />
        </button>
      ))}
      {current && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setActive(undefined);
          }}
        >
          <DialogContent className="max-w-4xl" aria-describedby={undefined}>
            <DialogTitle className="break-words pr-6">
              {current.title || "#" + (items.indexOf(current) + 1)}
            </DialogTitle>
            <img
              src={current.url}
              alt={current.title}
              className="max-h-[75dvh] w-full object-contain"
            />
          </DialogContent>
        </Dialog>
      )}
      {selected.length + (lessons.data?.length ?? 0) > limit && (
        <button
          type="button"
          className="px-3 text-primary-700"
          onClick={() => setLimit((value) => value + 6)}
        >
          +{selected.length + (lessons.data?.length ?? 0) - limit}
        </button>
      )}
      {loading && !items.length && !failed && (
        <Skeleton
          className="h-32 w-44 max-w-full rounded-lg motion-reduce:animate-none"
          role="status"
          aria-label={t("common.button.loading")}
        />
      )}
      {failed && <span role="status">{t("courseAuthoring.images.failed")}</span>}
      {preview && !items.length && !failed && !loading && (
        <span role="status">{t("courseAuthoring.images.empty")}</span>
      )}
    </div>
  );
}
