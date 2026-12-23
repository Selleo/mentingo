import { act, fireEvent, screen } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { contentViewerPlugins } from "~/components/RichText/plugins";
import { renderWith } from "~/utils/testUtils";

import { ASSISTANT_HANDLES } from "../../../../e2e/data/assistant/handles";

import { MOCK_WRITING_TIME, runLessonAiOnNote } from "./lessonAiMock";
import { addLessonAiNote, createLessonAiNotesPlugin, getLessonAiNotes } from "./lessonAiNotes";
import { LESSON_AI_PANEL_WRITING_TEST_ID, LessonAiPanel } from "./LessonAiPanel";

import type { Editor as ReactEditor } from "@tiptap/react";

vi.mock("~/modules/Voice/hooks/useTranscription", () => ({
  useTranscription: () => ({
    startRecording: vi.fn(),
    stopRecording: vi.fn(),
    cancelTranscription: vi.fn(),
  }),
}));
vi.mock("@mentingo/voice", () => ({
  VoiceLevelBars: () => <span data-testid="voice-levels" />,
}));

const createdEditors: Editor[] = [];

const createEditor = () => {
  const editor = new Editor({
    extensions: contentViewerPlugins,
    content: "<p>Learners rarely read a lesson.</p>",
  });
  editor.registerPlugin(createLessonAiNotesPlugin({ accept: "Accept", reject: "Reject" }));
  createdEditors.push(editor);
  return editor as unknown as ReactEditor;
};

const noteLearners = (editor: ReactEditor, comment: string) =>
  addLessonAiNote(editor, { from: 1, to: 1 + "Learners".length, comment });

afterEach(() => {
  vi.useRealTimers();
  createdEditors.splice(0).forEach((editor) => editor.destroy());
});

describe("LessonAiPanel", () => {
  it("explains both ways to ask AI and sends nothing without words or notes", () => {
    const editor = createEditor();
    renderWith().render(<LessonAiPanel editor={editor} />);

    expect(
      screen.getByText(/Write what to change in the whole lesson, or select text/),
    ).toBeInTheDocument();
    expect(screen.getByTestId(ASSISTANT_HANDLES.SEND)).toBeDisabled();
  });

  it("changes the whole lesson when there are no notes, and refines it with the next request", () => {
    vi.useFakeTimers();
    const editor = createEditor();
    renderWith().render(<LessonAiPanel editor={editor} />);

    fireEvent.change(screen.getByTestId(ASSISTANT_HANDLES.COMPOSER), {
      target: { value: "Reword it" },
    });
    fireEvent.click(screen.getByTestId(ASSISTANT_HANDLES.SEND));

    // While AI works: the assistant's loader, a spinner on the card, the paragraph pulsing.
    expect(screen.getByTestId(LESSON_AI_PANEL_WRITING_TEST_ID)).toHaveTextContent(
      "AI is working on 1 piece…",
    );
    expect(screen.getByText("AI is writing…")).toBeInTheDocument();
    expect(editor.view.dom.querySelector(".lesson-ai-note--writing")).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(MOCK_WRITING_TIME);
    });

    expect(screen.queryByTestId(LESSON_AI_PANEL_WRITING_TEST_ID)).not.toBeInTheDocument();
    expect(editor.view.dom.querySelector(".lesson-ai-note--writing")).toBeNull();
    expect(screen.getByText("Whole lesson · 1 paragraph")).toBeInTheDocument();
    expect(screen.getByText("Reword it")).toBeInTheDocument();
    expect(screen.getByText("Proposal in the lesson · version 1")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId(ASSISTANT_HANDLES.COMPOSER), {
      target: { value: "krócej" },
    });
    fireEvent.click(screen.getByTestId(ASSISTANT_HANDLES.SEND));
    act(() => {
      vi.advanceTimersByTime(MOCK_WRITING_TIME);
    });

    expect(screen.getByText("Proposal in the lesson · version 2")).toBeInTheDocument();
  });

  it("lists notes as they are added and removes one", () => {
    const editor = createEditor();
    renderWith().render(<LessonAiPanel editor={editor} />);

    act(() => {
      noteLearners(editor, "Say students");
    });

    expect(screen.getByText("Learners")).toBeInTheDocument();
    expect(screen.getByText("Say students")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove comment" }));

    expect(getLessonAiNotes(editor).notes).toHaveLength(0);
    expect(screen.queryByText("Say students")).not.toBeInTheDocument();
  });

  it("shows AI working on a new comment at once and accepts all proposals", () => {
    vi.useFakeTimers();
    const editor = createEditor();
    renderWith().render(<LessonAiPanel editor={editor} />);
    act(() => {
      runLessonAiOnNote(editor, noteLearners(editor, "").id);
    });

    expect(screen.getByTestId(LESSON_AI_PANEL_WRITING_TEST_ID)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(MOCK_WRITING_TIME);
    });

    expect(screen.getByText("1 proposal")).toBeInTheDocument();
    expect(screen.getByText("Proposal in the lesson · version 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));

    expect(editor.state.doc.textContent).toBe("Students rarely read a lesson.");
    expect(screen.queryByText("1 proposal")).not.toBeInTheDocument();
  });
});
