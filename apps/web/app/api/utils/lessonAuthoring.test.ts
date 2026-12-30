import { LESSON_TYPES } from "@repo/shared";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { server } from "~/utils/mocks/node";

import { readLessonTarget } from "../queries/useLessonAuthoring";

import { prepareLessonWrite } from "./lessonAuthoring";

const courseId = crypto.randomUUID();
const published = { chapter: crypto.randomUUID(), lesson: crypto.randomUUID() };
const copy = { chapter: crypto.randomUUID(), lesson: crypto.randomUUID() };
const version = { id: crypto.randomUUID(), minor: 1 };
const draft = { id: crypto.randomUUID(), minor: null };

function arrange(draftName: string) {
  let inDraft = false;
  server.use(
    http.get("*/api/course/beta-course-by-id", () => {
      const ids = inDraft ? copy : published;
      const current = inDraft ? draft : version;
      return HttpResponse.json({
        data: {
          id: courseId,
          baseLanguage: "en",
          availableLocales: ["en"],
          chapters: [
            {
              id: ids.chapter,
              courseVersionId: current.id,
              versionMinor: current.minor,
              lessons: [
                {
                  id: ids.lesson,
                  type: LESSON_TYPES.AI_MENTOR,
                  title: "Practice",
                  contentRevision: 1,
                  // A copied settings row always gets a new id.
                  aiMentor: {
                    id: crypto.randomUUID(),
                    lessonId: ids.lesson,
                    name: inDraft ? draftName : "Customer",
                  },
                },
              ],
            },
          ],
        },
      });
    }),
    http.get(`*/api/course/${courseId}/versions`, () =>
      HttpResponse.json({ data: { courseId, currentVersion: version, draftRequired: true } }),
    ),
    http.post(`*/api/course/${courseId}/versions/draft`, () => {
      inDraft = true;
      return HttpResponse.json({
        data: {
          courseId,
          currentVersion: version,
          draft,
          copiedIds: [
            { publishedId: published.chapter, draftId: copy.chapter },
            { publishedId: published.lesson, draftId: copy.lesson },
          ],
        },
      });
    }),
  );
  return readLessonTarget({
    courseId,
    chapterId: published.chapter,
    lessonId: published.lesson,
    language: "en",
    type: LESSON_TYPES.AI_MENTOR,
  });
}

describe("prepareLessonWrite for an AI Mentor lesson in a live course", () => {
  it("moves the first save to the draft without a false conflict", async () => {
    const target = await arrange("Customer");
    expect(await prepareLessonWrite(target)).toMatchObject({ lessonId: copy.lesson });
  });

  it("still refuses when the mentor was changed in the draft", async () => {
    const target = await arrange("Someone else's name");
    await expect(prepareLessonWrite(target)).rejects.toThrow("studentLessonView.inline.conflict");
  });
});
