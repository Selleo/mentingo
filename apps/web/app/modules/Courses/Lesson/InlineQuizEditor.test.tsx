import { LESSON_TYPES } from "@repo/shared";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { quizDocument, type QuizDocument } from "~/api/mutations/useSaveInlineQuiz";
import { renderWith } from "~/utils/testUtils";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { InlineQuizEditor } from "./InlineQuizEditor";

import type { LessonAuthoringTarget } from "~/api/queries/useLessonAuthoring";
import type { QuizLessonFormValues } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/validators/quizLessonFormSchema";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
}));

vi.mock("@remix-run/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@remix-run/react")>()),
  useBlocker: () => ({ state: "unblocked" }),
  useBeforeUnload: vi.fn(),
}));
vi.mock("~/api/mutations/useSaveInlineQuiz", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/api/mutations/useSaveInlineQuiz")>()),
  useSaveInlineQuiz: () => ({ mutateAsync: mocks.save }),
}));
vi.mock("~/api/queries/useCurrentUser", () => ({
  useCurrentUser: () => ({ data: { id: "author" } }),
}));
vi.mock("~/modules/Courses/context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => ({ course: { slug: "world" } }),
}));
vi.mock("~/modules/Editing/recovery", () => ({
  readRecovery: mocks.read,
  writeRecovery: mocks.write,
}));
vi.mock("./useLessonEditingPresence", () => ({ useLessonEditingPresence: () => [] }));
vi.mock("./QuizSettingsBox", async () => {
  const { useFormContext } = await import("react-hook-form");
  return {
    QuizSettingsBox: () => {
      const { register } = useFormContext<QuizLessonFormValues>();
      return (
        <input aria-label="time limit" {...register("timeLimitMinutes", { valueAsNumber: true })} />
      );
    },
  };
});
vi.mock("./InlineQuizQuestions", async () => {
  const { useFormContext } = await import("react-hook-form");
  return {
    InlineQuizQuestions: () => {
      const { register } = useFormContext<QuizLessonFormValues>();
      return <input aria-label="question" {...register("questions.0.title")} />;
    },
  };
});

const target = {
  courseId: "course",
  chapterId: "chapter",
  lessonId: "lesson",
  type: LESSON_TYPES.QUIZ,
  language: "en",
  baseLanguage: "en",
  writeGuard: { courseVersionId: "version", versionMinor: null, expectedRevision: 1 },
  chapter: { id: "chapter" },
  lesson: {
    id: "lesson",
    title: "Europe",
    type: LESSON_TYPES.QUIZ,
    questions: [
      {
        id: "question",
        type: "single_choice",
        title: "Where is Warsaw?",
        options: [
          { id: "right", optionText: "Poland", isCorrect: true },
          { id: "wrong", optionText: "France", isCorrect: false },
        ],
      },
    ],
  },
} as unknown as LessonAuthoringTarget;

const renderEditor = async () => {
  const view = renderWith({ withQuery: true }).render(
    <InlineQuizEditor target={target} kicker={null} />,
  );
  await waitFor(() => expect(screen.getByLabelText("question").closest("[inert]")).toBeNull());
  return view;
};

const savedChanges = () => mocks.save.mock.calls.map(([{ changes }]) => changes.body);

describe("InlineQuizEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.read.mockResolvedValue(undefined);
    mocks.save.mockImplementation(async ({ base, changes }) => ({
      kind: "saved",
      document: { ...base, ...changes },
    }));
  });

  it("saves a setting as soon as the author leaves it", async () => {
    await renderEditor();
    const input = screen.getByLabelText("time limit");
    fireEvent.change(input, { target: { value: "15" } });
    expect(mocks.save).not.toHaveBeenCalled();
    fireEvent.blur(input);
    await waitFor(() => expect(savedChanges()).toMatchObject([{ timeLimitMinutes: 15 }]));
  });

  it("saves a pending edit when the editor closes", async () => {
    const { unmount } = await renderEditor();
    fireEvent.change(screen.getByLabelText("question"), { target: { value: "Where is Kraków?" } });
    unmount();
    expect(savedChanges()).toMatchObject([{ questions: [{ title: "Where is Kraków?" }] }]);
  });

  it("keeps unsaved edits in the browser and restores them after a reload", async () => {
    await renderEditor();
    fireEvent.change(screen.getByLabelText("question"), { target: { value: "Unsaved" } });
    expect(mocks.write).toHaveBeenLastCalledWith(
      "author:course:version::lesson:en",
      expect.anything(),
      expect.objectContaining({ uploading: false }),
    );
    const [, base, value] = mocks.write.mock.lastCall ?? [];
    document.body.innerHTML = "";

    mocks.save.mockClear();
    mocks.read.mockResolvedValue({ base, value });
    renderWith({ withQuery: true }).render(<InlineQuizEditor target={target} kicker={null} />);
    const restore = await screen.findByTestId(LEARNING_HANDLES.INLINE_RESTORE);
    expect(screen.getByLabelText("question").closest("[inert]")).not.toBeNull();
    await act(async () => fireEvent.click(restore));

    expect(screen.getByLabelText("question")).toHaveValue("Unsaved");
    expect(savedChanges()).toMatchObject([{ questions: [{ title: "Unsaved" }] }]);
  });

  it("offers a copy of the unsaved quiz once the version has changed", async () => {
    const writeText = vi.fn();
    vi.stubGlobal("navigator", Object.assign(navigator, { clipboard: { writeText } }));
    mocks.save.mockResolvedValue({ kind: "invalidated" });
    await renderEditor();
    const input = screen.getByLabelText("question");
    fireEvent.change(input, { target: { value: "My edit" } });
    fireEvent.blur(input);

    fireEvent.click(await screen.findByTestId(LEARNING_HANDLES.INLINE_COPY));
    expect(writeText).toHaveBeenCalledWith("Europe\n\n1. My edit\n✓ Poland\n- France");
  });

  it("ignores a stored copy that matches the saved quiz", async () => {
    const saved: QuizDocument = quizDocument(target);
    mocks.read.mockResolvedValue({ base: saved, value: saved });
    await renderEditor();
    expect(screen.queryByTestId(LEARNING_HANDLES.INLINE_RESTORE)).toBeNull();
  });
});
