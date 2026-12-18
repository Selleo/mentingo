import { isAxiosError } from "axios";
import { http, HttpResponse } from "msw";

import { useAuthStore } from "~/modules/Auth/authStore";
import { server } from "~/utils/mocks/node";

import { ApiClient } from "../api-client";

import {
  openCourseEditor,
  registerDraftStarter,
  rememberDraftIds,
  startDraftInBackground,
  waitForDraftWrites,
} from "./courseDraftHandoff";

const COURSE_ID = "2b0e8a4e-5f43-4d0c-9f1e-6c1d1b7a0f10";
const OTHER_COURSE_ID = "8c4d2f1a-6b3e-4a9d-8e7f-1d2c3b4a5f60";
const PUBLISHED_LESSON_ID = "0f6c1e4b-1c7a-4c59-9d43-2f1a8f6b3e21";
const DRAFT_LESSON_ID = "7d2b9c35-8e61-4f0a-b7d4-5c3e2a1f9b08";
const COPIED_IDS = [{ publishedId: PUBLISHED_LESSON_ID, draftId: DRAFT_LESSON_ID }];
const DRAFT_REQUIRED = "courseVersion.errors.draftRequired";

type ReceivedWrite = { lessonId: string; body: unknown };

/** The published lesson needs a draft; only its copy in the draft accepts writes. */
const arrangeLessonEndpoints = () => {
  const receivedWrites: ReceivedWrite[] = [];
  const receivedReads: string[] = [];

  server.use(
    http.put("*/api/lesson/:lessonId/ai-judge-configuration", async ({ params, request }) => {
      const lessonId = String(params.lessonId);
      receivedWrites.push({ lessonId, body: await request.json() });

      if (lessonId !== DRAFT_LESSON_ID) {
        return HttpResponse.json({ message: DRAFT_REQUIRED }, { status: 400 });
      }

      return HttpResponse.json({ data: { lessonId } });
    }),
    http.get("*/api/lesson/:lessonId/ai-judge-configuration", ({ params }) => {
      receivedReads.push(String(params.lessonId));

      return HttpResponse.json({ data: { lessonId: params.lessonId } });
    }),
  );

  return { receivedWrites, receivedReads };
};

const arrangeDraftStarter = () => {
  const draftStart: { count: number; finish: () => void } = { count: 0, finish: () => undefined };
  const unregister = registerDraftStarter(COURSE_ID, () => {
    draftStart.count += 1;

    return new Promise((resolve) => {
      draftStart.finish = () => {
        rememberDraftIds(COURSE_ID, COPIED_IDS);
        resolve(undefined);
      };
    });
  });

  return { draftStart, unregister };
};

const saveLessonTitle = (lessonId: string) =>
  ApiClient.instance.put(`/api/lesson/${lessonId}/ai-judge-configuration`, {
    lessonId,
    description: `<a href="/api/lesson/${lessonId}">link</a>`,
  });

describe("writes made while a course draft is started", () => {
  const cleanups: (() => void)[] = [];

  beforeEach(() => {
    useAuthStore.setState({ isLoggedIn: true });
    cleanups.push(openCourseEditor(COURSE_ID));
  });

  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup());
  });

  it("waits for the draft and sends the write to the draft's copy of the lesson", async () => {
    const { receivedWrites } = arrangeLessonEndpoints();
    const { draftStart, unregister } = arrangeDraftStarter();
    cleanups.push(unregister);

    const draftStarting = startDraftInBackground(COURSE_ID);
    const saving = saveLessonTitle(PUBLISHED_LESSON_ID);
    draftStart.finish();
    await draftStarting;
    const response = await saving;

    expect(response.data).toEqual({ data: { lessonId: DRAFT_LESSON_ID } });
    expect(receivedWrites).toEqual([
      {
        lessonId: DRAFT_LESSON_ID,
        body: {
          lessonId: DRAFT_LESSON_ID,
          description: `<a href="/api/lesson/${DRAFT_LESSON_ID}">link</a>`,
        },
      },
    ]);
  });

  it("starts the draft once when a write is refused for needing one and sends it again", async () => {
    const { receivedWrites } = arrangeLessonEndpoints();
    const { draftStart, unregister } = arrangeDraftStarter();
    cleanups.push(unregister);

    const saving = saveLessonTitle(PUBLISHED_LESSON_ID);
    await vi.waitFor(() => expect(draftStart.count).toBe(1));
    draftStart.finish();
    const response = await saving;

    expect(response.data).toEqual({ data: { lessonId: DRAFT_LESSON_ID } });
    expect(receivedWrites.map(({ lessonId }) => lessonId)).toEqual([
      PUBLISHED_LESSON_ID,
      DRAFT_LESSON_ID,
    ]);
  });

  it("lets the editor reload on the draft only once a refused write is saved in it", async () => {
    const { receivedWrites } = arrangeLessonEndpoints();
    const { draftStart, unregister } = arrangeDraftStarter();
    cleanups.push(unregister);
    const writesSavedWhenReloading: string[][] = [];

    const saving = saveLessonTitle(PUBLISHED_LESSON_ID);
    await vi.waitFor(() => expect(draftStart.count).toBe(1));
    draftStart.finish();
    await waitForDraftWrites();
    writesSavedWhenReloading.push(receivedWrites.map(({ lessonId }) => lessonId));
    await saving;

    expect(writesSavedWhenReloading).toEqual([[PUBLISHED_LESSON_ID, DRAFT_LESSON_ID]]);
  });

  it("keeps reading published lessons by their own IDs", async () => {
    const { receivedReads } = arrangeLessonEndpoints();
    rememberDraftIds(COURSE_ID, COPIED_IDS);

    await ApiClient.instance.get(`/api/lesson/${PUBLISHED_LESSON_ID}/ai-judge-configuration`);

    expect(receivedReads).toEqual([PUBLISHED_LESSON_ID]);
  });

  it("returns the refusal when no draft can be started for the write", async () => {
    const { receivedWrites } = arrangeLessonEndpoints();

    const status = await saveLessonTitle(PUBLISHED_LESSON_ID).then(
      () => 200,
      (error: unknown) => (isAxiosError(error) ? error.response?.status : undefined),
    );

    expect(status).toBe(400);
    expect(receivedWrites).toHaveLength(1);
  });

  it("sends writes to published lessons once the editor has left the course", async () => {
    const { receivedWrites } = arrangeLessonEndpoints();
    rememberDraftIds(COURSE_ID, COPIED_IDS);
    cleanups.splice(0).forEach((cleanup) => cleanup());

    await saveLessonTitle(PUBLISHED_LESSON_ID).catch(() => undefined);

    expect(receivedWrites.map(({ lessonId }) => lessonId)).toEqual([PUBLISHED_LESSON_ID]);
  });

  it("leaves writes that are not course authoring alone while a draft is edited", async () => {
    const receivedBodies: unknown[] = [];
    server.use(
      http.post("*/api/lesson/evaluation-quiz", async ({ request }) => {
        receivedBodies.push(await request.json());

        return HttpResponse.json({ data: {} });
      }),
    );
    rememberDraftIds(COURSE_ID, COPIED_IDS);

    await ApiClient.instance.post("/api/lesson/evaluation-quiz", { lessonId: PUBLISHED_LESSON_ID });

    expect(receivedBodies).toEqual([{ lessonId: PUBLISHED_LESSON_ID }]);
  });

  it("leaves writes alone while another course is being edited", async () => {
    const { receivedWrites } = arrangeLessonEndpoints();
    rememberDraftIds(COURSE_ID, COPIED_IDS);
    cleanups.push(openCourseEditor(OTHER_COURSE_ID));

    await saveLessonTitle(PUBLISHED_LESSON_ID).catch(() => undefined);

    expect(receivedWrites.map(({ lessonId }) => lessonId)).toEqual([PUBLISHED_LESSON_ID]);
  });
});
