import { MAX_COURSE_AUTHORING_SOURCE_SIZE_BYTES, type SupportedLanguages } from "@repo/shared";

import { ApiClient } from "~/api/api-client";

export function lessonImages(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const images = new Map<string, string>();
  for (const element of template.content.querySelectorAll('img,[data-node-type="image"]')) {
    const path = element.getAttribute("data-src") ?? element.getAttribute("src") ?? "";
    const id = path.match(
      /^\/api\/lesson\/lesson-resource\/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/i,
    )?.[1];
    if (!id || images.has(id)) continue;
    images.set(id, element.getAttribute("data-alt") ?? element.getAttribute("alt") ?? "");
  }
  return Array.from(images, ([id, title]) => ({
    id,
    title,
    url: "/api/lesson/lesson-resource/" + id,
  }));
}

export async function listLessonImages(
  courseId: string,
  language: SupportedLanguages,
  lessonId: string,
  signal: AbortSignal,
) {
  const response = await ApiClient.api.courseAuthoringControllerGetAuthoringCourseContext(
    courseId,
    { language, lessonIds: [lessonId] },
    { signal },
  );
  const lesson = response.data.data.chapters
    .flatMap((chapter) => chapter.lessons)
    .find((item) => item.id === lessonId);
  return lessonImages(lesson?.description ?? "");
}

/** Fetch only scoped lessons in bounded batches. Repeated resource ids appear once. */
export async function listCourseImages(
  courseId: string,
  language: SupportedLanguages,
  lessonIds: string[],
  signal: AbortSignal,
) {
  const found = new Map<string, ReturnType<typeof lessonImages>[number]>();
  const allowed = new Set(lessonIds);
  for (let offset = 0; offset < lessonIds.length; offset += 25) {
    signal.throwIfAborted();
    const response = await ApiClient.api.courseAuthoringControllerGetAuthoringCourseContext(
      courseId,
      { language, lessonIds: lessonIds.slice(offset, offset + 25) },
      { signal },
    );
    for (const lesson of response.data.data.chapters.flatMap((chapter) => chapter.lessons)) {
      if (!allowed.has(lesson.id)) continue;
      for (const image of lessonImages(lesson.description ?? "")) {
        if (!found.has(image.id))
          found.set(image.id, {
            ...image,
            title: [lesson.title, image.title].filter(Boolean).join(" · "),
          });
      }
    }
  }
  return Array.from(found.values());
}

export async function lessonFile(resourceId: string, signal: AbortSignal) {
  const response = await ApiClient.api.lessonControllerGetLessonResource(resourceId, undefined, {
    format: "blob",
    signal,
  });
  const data: unknown = response.data;
  if (
    !(data instanceof Blob) ||
    !data.size ||
    data.size > MAX_COURSE_AUTHORING_SOURCE_SIZE_BYTES ||
    !["image/png", "image/jpeg", "image/webp"].includes(data.type)
  )
    throw new Error("Unsupported image");
  return new File([data], "lesson-" + resourceId + "." + data.type.slice(6), { type: data.type });
}
