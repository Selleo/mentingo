import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { useAuthStore } from "~/modules/Auth/authStore";
import { createEditableDocument } from "~/modules/Editing/editableDocument";
import { SAVE_RESULT_KIND } from "~/modules/Editing/editableDocument.types";
import { server } from "~/utils/mocks/node";

import { saveInlineLesson } from "./useSaveInlineLesson";

import type { InlineLesson } from "~/api/queries/useInlineLesson";

const base: InlineLesson = {
  courseId: "7e59c1ce-1f24-4147-899f-d71663e2a610",
  courseVersionId: "70f78289-d8a2-4c84-99e9-eaaaf73a174f",
  versionMinor: 1,
  id: "315f9765-d385-43cb-b521-6442f9384c96",
  revision: 3,
  title: "Authoring",
  description: "<p>Lesson</p>",
  language: "en",
};
const draft: InlineLesson = {
  ...base,
  versionMinor: null,
  revision: 1,
  courseVersionId: "541918c6-893d-4572-b9e3-11e44797630d",
  id: "8340dea4-9f31-446f-a572-b27858899d7b",
};
const publishedPath = `*/api/lesson/${base.id}/inline-content`;
const draftPath = `*/api/lesson/${draft.id}/inline-content`;
const startPath = `*/api/course/${base.courseId}/versions/draft`;
const conflict = (message: string) => HttpResponse.json({ message }, { status: 409 });
const draftRequired = () => conflict("courseVersion.errors.draftRequired");

describe("inline lesson HTTP writes", () => {
  beforeEach(() => {
    useAuthStore.setState({ isLoggedIn: true });
  });

  it("only sends edited fields, the locale and the original version and revision", async () => {
    const requests: unknown[] = [];
    const saved = { ...base, title: "Edited", revision: 4 };
    server.use(
      http.patch(publishedPath, async ({ request }) => {
        requests.push(await request.json());
        return HttpResponse.json({ data: saved });
      }),
    );
    expect(await saveInlineLesson(base, { title: "Edited" })).toEqual({
      kind: SAVE_RESULT_KIND.SAVED,
      document: saved,
    });
    expect(requests).toEqual([
      {
        title: "Edited",
        language: "en",
        expectedRevision: 3,
        courseVersionId: base.courseVersionId,
        versionMinor: 1,
      },
    ]);
  });

  it.each([
    { id: draft.id },
    { language: "de" },
    { courseId: draft.id },
    { versionMinor: 2 },
    { revision: 2 },
  ])("rejects a stale or misdirected successful response %j", async (change) => {
    server.use(
      http.patch(publishedPath, () => HttpResponse.json({ data: { ...base, ...change } })),
    );
    expect(await saveInlineLesson(base, { title: "Changed" })).toEqual({
      kind: SAVE_RESULT_KIND.INVALIDATED,
    });
  });

  it("starts a required draft once, reads the copied lesson and remaps references before retrying", async () => {
    const original = { ...base, description: `<a href="/lesson/${base.id}">Link</a>` };
    const copied = { ...draft, description: `<a href="/lesson/${draft.id}">Link</a>` };
    const starts: Record<string, string>[] = [];
    const requests: unknown[] = [];
    server.use(
      http.patch(publishedPath, draftRequired),
      http.post(startPath, ({ request }) => {
        starts.push(Object.fromEntries(new URL(request.url).searchParams));
        return HttpResponse.json({
          data: {
            courseId: base.courseId,
            draft: { id: draft.courseVersionId },
            currentVersion: { id: base.courseVersionId, minor: base.versionMinor },
            copiedIds: [{ publishedId: base.id, draftId: draft.id }],
          },
        });
      }),
      http.get(draftPath, () => HttpResponse.json({ data: copied })),
      http.patch(draftPath, async ({ request }) => {
        requests.push(await request.json());
        return HttpResponse.json({
          data: { ...copied, description: copied.description + "<p>New</p>", revision: 2 },
        });
      }),
    );
    const editor = createEditableDocument({
      initial: original,
      fields: ["title", "description"],
      save: saveInlineLesson,
    });
    editor.update({ description: original.description + "<p>New</p>" });
    expect(await editor.flush()).toBe(true);
    expect(starts).toEqual([
      { expectedVersionId: base.courseVersionId, expectedVersionMinor: String(base.versionMinor) },
    ]);
    expect(requests).toEqual([
      {
        description: copied.description + "<p>New</p>",
        language: "en",
        expectedRevision: 1,
        courseVersionId: draft.courseVersionId,
        versionMinor: null,
      },
    ]);
    expect(editor.snapshot().base.id).toBe(draft.id);
  });

  it("invalidates the edit if the publication changed before the draft could be created", async () => {
    server.use(
      http.patch(publishedPath, draftRequired),
      http.post(startPath, () =>
        HttpResponse.json({ message: "courseVersion.errors.versionFrozen" }, { status: 409 }),
      ),
    );
    expect(await saveInlineLesson(base, { title: "Stale" })).toEqual({
      kind: SAVE_RESULT_KIND.INVALIDATED,
    });
  });

  it("does not retarget a stale save if a different version was published during draft creation", async () => {
    server.use(
      http.patch(publishedPath, draftRequired),
      http.post(startPath, () =>
        HttpResponse.json({
          data: {
            courseId: base.courseId,
            draft: { id: draft.courseVersionId },
            currentVersion: { id: base.courseVersionId, minor: 2 },
            copiedIds: [{ publishedId: base.id, draftId: draft.id }],
          },
        }),
      ),
    );
    expect(await saveInlineLesson(base, { title: "Stale" })).toEqual({
      kind: SAVE_RESULT_KIND.INVALIDATED,
    });
  });

  it("reads a server conflict in the edited locale without writing it back", async () => {
    const current = { ...base, title: "Aktualna", language: "pl", revision: 4 };
    const reads: string[] = [];
    server.use(
      http.patch(publishedPath, () => conflict("studentLessonView.inline.conflict")),
      http.get(publishedPath, ({ request }) => {
        reads.push(new URL(request.url).search);
        return HttpResponse.json({ data: current });
      }),
    );
    expect(await saveInlineLesson({ ...base, language: "pl" }, { title: "Moja" })).toEqual({
      kind: SAVE_RESULT_KIND.CHANGED,
      document: current,
    });
    expect(reads).toEqual(["?language=pl"]);
  });

  it.each([403, 404, 409])(
    "stops a draft write when the target is no longer writable (%i)",
    async (status) => {
      server.use(
        http.patch(draftPath, () =>
          HttpResponse.json({ message: "courseVersion.errors.draftRequired" }, { status }),
        ),
      );
      expect(await saveInlineLesson(draft, { title: "Old draft" })).toEqual({
        kind: SAVE_RESULT_KIND.INVALIDATED,
      });
    },
  );

  it("stops a conflict read when the draft has been discarded during the request", async () => {
    server.use(
      http.patch(draftPath, () => conflict("studentLessonView.inline.conflict")),
      http.get(draftPath, () => new HttpResponse(null, { status: 404 })),
    );
    expect(await saveInlineLesson(draft, { title: "Stale" })).toEqual({
      kind: SAVE_RESULT_KIND.INVALIDATED,
    });
  });

  it("stops when the language is removed while editing", async () => {
    server.use(
      http.patch(publishedPath, () =>
        HttpResponse.json(
          { message: "adminCourseView.toast.languageNotSupported" },
          { status: 400 },
        ),
      ),
    );
    expect(await saveInlineLesson(base, { title: "Stale" })).toEqual({
      kind: SAVE_RESULT_KIND.INVALIDATED,
    });
  });

  it("prevents a conflict fetch from accepting another locale or draft", async () => {
    server.use(
      http.patch(publishedPath, () => conflict("studentLessonView.inline.conflict")),
      http.get(publishedPath, () => HttpResponse.json({ data: draft })),
    );
    expect(await saveInlineLesson(base, { title: "Unrelated" })).toEqual({
      kind: SAVE_RESULT_KIND.INVALIDATED,
    });
  });
});
