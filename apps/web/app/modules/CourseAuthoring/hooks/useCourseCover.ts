import {
  MAX_COURSE_AUTHORING_SOURCE_SIZE_BYTES,
  SUPPORTED_IMAGE_VARIANT_MIME_TYPES,
} from "@repo/shared";
import { useEffect, useState } from "react";

import { ApiClient } from "~/api/api-client";

/** Keep the displayed bytes and the selected file identical, even across a concurrent cover change. */
export function useCourseCover(courseId?: string) {
  const [cover, setCover] = useState<{ courseId: string; url: string; file: File }>();
  const [failedId, setFailedId] = useState<string>();
  useEffect(() => {
    setCover(undefined);
    setFailedId(undefined);
    if (!courseId) return;
    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;
    async function read(id: string) {
      try {
        const { data } = await ApiClient.api.courseAuthoringControllerGetAuthoringCover(id, {
          signal,
        });
        signal.throwIfAborted();
        if (
          !(data instanceof Blob) ||
          !data.size ||
          data.size > MAX_COURSE_AUTHORING_SOURCE_SIZE_BYTES ||
          !SUPPORTED_IMAGE_VARIANT_MIME_TYPES.some((type) => type === data.type)
        )
          throw new Error("Unsupported cover");
        const file = new File([data], "course-cover." + data.type.slice(6), { type: data.type });
        url = URL.createObjectURL(file);
        setCover({ courseId: id, file, url });
      } catch {
        if (!signal.aborted) setFailedId(id);
      }
    }
    void read(courseId);
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [courseId]);
  return {
    image: cover?.courseId === courseId ? cover : undefined,
    loading: Boolean(courseId && cover?.courseId !== courseId && failedId !== courseId),
    failed: Boolean(courseId && failedId === courseId),
  };
}
