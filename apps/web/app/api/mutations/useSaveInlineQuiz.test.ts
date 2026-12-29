import { LESSON_TYPES } from "@repo/shared";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { useAuthStore } from "~/modules/Auth/authStore";
import { createEditableDocument } from "~/modules/Editing/editableDocument";
import { SAVE_STATUS } from "~/modules/Editing/editableDocument.types";
import { server } from "~/utils/mocks/node";

import { readLessonTarget } from "../queries/useLessonAuthoring";
import { prepareLessonWrite } from "../utils/lessonAuthoring";

import {
  equalQuizFields,
  quizDocument,
  saveInlineQuiz,
  type QuizDocument,
} from "./useSaveInlineQuiz";

const courseId = crypto.randomUUID();
const currentVersion = { id: crypto.randomUUID(), minor: 2 };
const draft = { id: crypto.randomUUID(), minor: null };
const versionsURL = `*/api/course/${courseId}/versions`;
const ids = () => ({
  chapter: crypto.randomUUID(),
  lesson: crypto.randomUUID(),
  question: crypto.randomUUID(),
  right: crypto.randomUUID(),
  wrong: crypto.randomUUID(),
});
const published = ids();
const copy = ids();

function arrange() {
  const starts: unknown[] = [];
  const writes: unknown[] = [];
  const state = {
    inDraft: false,
    removed: false,
    version: currentVersion,
    revision: 1,
    prompt: "Where is Warsaw?",
    draftTitle: "Europe",
    draftRequired: true,
  };
  const course = () => {
    const target = state.inDraft ? copy : published;
    const version = state.inDraft ? draft : currentVersion;
    return {
      id: courseId,
      baseLanguage: "en",
      availableLocales: ["en"],
      chapters: [
        {
          id: target.chapter,
          courseVersionId: version.id,
          versionMinor: version.minor,
          lessons: state.removed
            ? []
            : [
                {
                  id: target.lesson,
                  type: LESSON_TYPES.QUIZ,
                  title: state.inDraft ? state.draftTitle : "Europe",
                  contentRevision: state.revision,
                  questions: [
                    {
                      type: "photo_question_single_choice",
                      id: target.question,
                      title: state.prompt,
                      photoS3Key: "photos/europe.png",
                      photoS3SingedUrl: `https://example.test/${crypto.randomUUID()}`,
                      options: [
                        { id: target.right, optionText: "Poland", isCorrect: true },
                        { id: target.wrong, optionText: "France", isCorrect: false },
                      ],
                    },
                  ],
                },
              ],
        },
      ],
    };
  };
  server.use(
    http.get("*/api/course/beta-course-by-id", () => HttpResponse.json({ data: course() })),
    http.get(versionsURL, () =>
      HttpResponse.json({
        data: {
          courseId,
          currentVersion: state.version,
          draftRequired: state.draftRequired,
        },
      }),
    ),
    http.post(`${versionsURL}/draft`, ({ request }) => {
      starts.push(Object.fromEntries(new URL(request.url).searchParams));
      state.inDraft = true;
      return HttpResponse.json({
        data: {
          courseId,
          currentVersion,
          draft,
          copiedIds: Object.entries(published).map(([field, publishedId]) => ({
            publishedId,
            draftId: copy[field as keyof typeof copy],
          })),
        },
      });
    }),
    http.patch("*/api/lesson/beta-update-lesson/quiz", async ({ request }) => {
      if (!state.draftRequired && !state.inDraft) {
        // A learner started between the check and the save.
        state.draftRequired = true;
        return HttpResponse.json(
          { message: "courseVersion.errors.draftRequired" },
          { status: 409 },
        );
      }
      writes.push({ id: new URL(request.url).searchParams.get("id"), body: await request.json() });
      return HttpResponse.json({ data: { revision: ++state.revision } });
    }),
  );
  return { state, starts, writes };
}

async function start() {
  const target = await readLessonTarget({
    courseId,
    lessonId: published.lesson,
    chapterId: published.chapter,
    language: "en",
    type: LESSON_TYPES.QUIZ,
  });
  const editor = createEditableDocument<QuizDocument>({
    initial: quizDocument(target),
    fields: ["title", "body", "uploading"],
    equal: equalQuizFields,
    save: (base, changes) => saveInlineQuiz("world", { base, changes }),
  });
  const changeQuestion = (title: string) => {
    const body = structuredClone(editor.snapshot().value.body);
    body.questions[0].title = title;
    editor.update({ body });
    return editor.flush();
  };
  return { target, editor, changeQuestion };
}

describe("quiz autosave across course versions", () => {
  beforeEach(() => {
    useAuthStore.setState({ isLoggedIn: true });
  });

  it("only starts on write, remaps nested IDs and uses the returned revision on the next save", async () => {
    const { state, starts, writes } = arrange();
    const { editor, changeQuestion } = await start();
    expect(starts).toHaveLength(0);
    state.draftTitle = "Europe, revised";
    expect(await changeQuestion("Which country?")).toBe(true);
    expect(editor.snapshot().base.title).toBe("Europe, revised");
    expect(await changeQuestion("Where is Kraków?")).toBe(true);
    expect(starts).toEqual([{ expectedVersionId: currentVersion.id, expectedVersionMinor: "2" }]);
    expect(writes).toHaveLength(2);
    expect(writes[0]).toMatchObject({
      id: copy.lesson,
      body: {
        language: "en",
        title: "Europe, revised",
        writeGuard: { courseVersionId: draft.id, versionMinor: null, expectedRevision: 1 },
        questions: [
          {
            id: copy.question,
            title: "Which country?",
            options: [{ id: copy.right }, { id: copy.wrong }],
          },
        ],
      },
    });
    expect(writes[1]).toMatchObject({
      id: copy.lesson,
      body: { writeGuard: { expectedRevision: 2 } },
    });
  });

  it("stops on an overlapping edit and keeps the selected version of the question", async () => {
    const { state, writes } = arrange();
    const { editor, changeQuestion } = await start();
    state.prompt = "An edit by someone else";
    expect(await changeQuestion("My edit")).toBe(false);
    expect(editor.snapshot().status).toBe(SAVE_STATUS.CONFLICT);
    expect(writes).toHaveLength(0);
    expect(await editor.resolve(false)).toBe(true);
    expect(editor.snapshot().value.body.questions[0].title).toBe(state.prompt);
    expect(writes).toHaveLength(0);
  });

  it("refuses a stale publication before starting a draft or writing anything", async () => {
    const { state, starts, writes } = arrange();
    const { editor, changeQuestion } = await start();
    state.version = { ...currentVersion, minor: 3 };
    expect(await changeQuestion("Stale")).toBe(false);
    expect(editor.snapshot().status).toBe(SAVE_STATUS.INVALIDATED);
    expect(starts).toHaveLength(0);
    expect(writes).toHaveLength(0);
  });

  it("prevents a form submission from overwriting changes already in a draft", async () => {
    const { state, writes } = arrange();
    const { target } = await start();
    state.draftTitle = "Updated elsewhere";
    await expect(prepareLessonWrite(target)).rejects.toThrow("studentLessonView.inline.conflict");
    expect(writes).toHaveLength(0);
  });

  it("does not fall back to a published lesson if the draft counterpart was deleted", async () => {
    const { state, writes } = arrange();
    const { editor, changeQuestion } = await start();
    state.removed = true;
    expect(await changeQuestion("Missing")).toBe(false);
    expect(editor.snapshot().status).toBe(SAVE_STATUS.INVALIDATED);
    expect(writes).toHaveLength(0);
  });

  it("moves to a draft when a learner starts between the check and the save", async () => {
    const { state, starts, writes } = arrange();
    state.draftRequired = false;
    const { editor, changeQuestion } = await start();
    expect(await changeQuestion("Late edit")).toBe(true);
    expect(starts).toHaveLength(1);
    expect(writes).toEqual([expect.objectContaining({ id: copy.lesson })]);
    expect(editor.snapshot().status).toBe(SAVE_STATUS.SAVED);
  });

  it("does not see a difference between a missing and an undefined field", () => {
    const answer = { id: "1", optionText: "Poland" };
    expect(
      equalQuizFields({ options: [answer] }, { options: [{ ...answer, feedback: undefined }] }),
    ).toBe(true);
    expect(equalQuizFields({ photoS3SingedUrl: "a" }, {})).toBe(true);
    expect(equalQuizFields([answer], [{ ...answer, optionText: "France" }])).toBe(false);
  });
});
