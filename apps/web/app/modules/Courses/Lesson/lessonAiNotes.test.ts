import { Editor } from "@tiptap/core";

import { contentViewerPlugins } from "~/components/RichText/plugins";

import { MOCK_WRITING_TIME, mockRewriteNotes, runLessonAiOnNote } from "./lessonAiMock";
import {
  acceptAllLessonAiProposals,
  acceptLessonAiProposal,
  addLessonAiNote,
  addLessonWideNotes,
  createLessonAiNotesPlugin,
  getLessonAiNotes,
  rejectAllLessonAiProposals,
  rejectLessonAiProposal,
  removeLessonAiNote,
  setLessonAiProposals,
} from "./lessonAiNotes";

import type { Editor as ReactEditor } from "@tiptap/react";

const createdEditors: Editor[] = [];

const createEditor = () => {
  const editor = new Editor({
    extensions: contentViewerPlugins,
    content: "<p>Learners rarely read a lesson.</p><p>Short paragraphs help.</p>",
  });
  editor.registerPlugin(createLessonAiNotesPlugin({ accept: "Accept", reject: "Reject" }));
  createdEditors.push(editor);
  return editor as unknown as ReactEditor;
};

afterEach(() => {
  createdEditors.splice(0).forEach((editor) => editor.destroy());
});

// Position range of a piece of text in the lesson.
const findText = (editor: ReactEditor, text: string) => {
  let range = { from: 0, to: 0 };
  editor.state.doc.descendants((node, position) => {
    const index = node.isText ? (node.text ?? "").indexOf(text) : -1;
    if (index >= 0) range = { from: position + index, to: position + index + text.length };
  });
  return range;
};

const lessonText = (editor: ReactEditor) =>
  editor.state.doc.textBetween(0, editor.state.doc.content.size, "|");

describe("lessonAiNotes", () => {
  it("adds a note with its quote and highlights it", () => {
    const editor = createEditor();

    addLessonAiNote(editor, { ...findText(editor, "rarely read"), comment: "simpler" });

    const [note] = getLessonAiNotes(editor).notes;
    expect(note.quote).toBe("rarely read");
    expect(note.comment).toBe("simpler");
    expect(editor.view.dom.querySelector(".lesson-ai-note")?.textContent).toBe("rarely read");
  });

  it("keeps a note on its text when text is typed before it", () => {
    const editor = createEditor();
    addLessonAiNote(editor, { ...findText(editor, "help"), comment: "" });

    editor.commands.insertContentAt(1, "Most ");

    const [note] = getLessonAiNotes(editor).notes;
    expect(editor.state.doc.textBetween(note.from, note.to)).toBe("help");
  });

  it("drops a note when its text is deleted", () => {
    const editor = createEditor();
    const range = findText(editor, "help");
    addLessonAiNote(editor, { ...range, comment: "" });

    editor.commands.deleteRange(range);

    expect(getLessonAiNotes(editor).notes).toHaveLength(0);
  });

  it("accepts one proposal, rejects another, and undo brings the old text back", () => {
    const editor = createEditor();
    const first = addLessonAiNote(editor, { ...findText(editor, "rarely read"), comment: "" });
    const second = addLessonAiNote(editor, { ...findText(editor, "Short"), comment: "" });
    setLessonAiProposals(editor, [
      { noteId: first.id, text: "seldom read", version: 1 },
      { noteId: second.id, text: "Brief", version: 1 },
    ]);
    expect(editor.view.dom.querySelectorAll(".lesson-ai-proposal")).toHaveLength(2);

    acceptLessonAiProposal(editor, first.id);
    rejectLessonAiProposal(editor, second.id);

    expect(lessonText(editor)).toBe("Learners seldom read a lesson.|Short paragraphs help.");
    expect(getLessonAiNotes(editor).notes.map((note) => note.id)).toEqual([second.id]);
    expect(getLessonAiNotes(editor).proposals).toHaveLength(0);

    editor.commands.undo();
    expect(lessonText(editor)).toBe("Learners rarely read a lesson.|Short paragraphs help.");
  });

  it("accepts or rejects every proposal at once", () => {
    const editor = createEditor();
    const notes = [
      addLessonAiNote(editor, { ...findText(editor, "Learners"), comment: "" }),
      addLessonAiNote(editor, { ...findText(editor, "Short paragraphs"), comment: "" }),
    ];
    setLessonAiProposals(editor, mockRewriteNotes(notes, ""));
    rejectAllLessonAiProposals(editor);
    expect(getLessonAiNotes(editor).proposals).toHaveLength(0);

    setLessonAiProposals(editor, mockRewriteNotes(notes, ""));
    acceptAllLessonAiProposals(editor);

    expect(lessonText(editor)).toBe("Students rarely read a lesson.|Brief paragraphs help.");
    expect(getLessonAiNotes(editor).notes).toHaveLength(0);
  });

  it("removes a note and its proposal", () => {
    const editor = createEditor();
    const note = addLessonAiNote(editor, { ...findText(editor, "Learners"), comment: "" });
    setLessonAiProposals(editor, [{ noteId: note.id, text: "Students", version: 1 }]);

    removeLessonAiNote(editor, note.id);

    expect(getLessonAiNotes(editor)).toEqual({
      notes: [],
      proposals: [],
      isWriting: false,
      writingNoteIds: [],
    });
  });

  it("starts AI on one note at once, and a request on its card gives the next version", () => {
    vi.useFakeTimers();
    const editor = createEditor();
    const learners = addLessonAiNote(editor, { ...findText(editor, "Learners"), comment: "" });
    const short = addLessonAiNote(editor, { ...findText(editor, "Short"), comment: "" });
    setLessonAiProposals(editor, [{ noteId: short.id, text: "Brief", version: 1 }]);

    runLessonAiOnNote(editor, learners.id);
    expect(getLessonAiNotes(editor).writingNoteIds).toEqual([learners.id]);
    expect(editor.view.dom.querySelector(".lesson-ai-note--writing")?.textContent).toBe("Learners");

    vi.advanceTimersByTime(MOCK_WRITING_TIME);
    runLessonAiOnNote(editor, learners.id, "shorter");
    vi.advanceTimersByTime(MOCK_WRITING_TIME);

    const { notes, proposals, writingNoteIds } = getLessonAiNotes(editor);
    expect(writingNoteIds).toEqual([]);
    // The panel shows the latest request on the note.
    expect(notes.find((note) => note.id === learners.id)?.comment).toBe("shorter");
    expect(proposals.find((proposal) => proposal.noteId === learners.id)?.version).toBe(2);
    // The other proposal stays as it was.
    expect(proposals.find((proposal) => proposal.noteId === short.id)).toEqual({
      noteId: short.id,
      text: "Brief",
      version: 1,
    });
    vi.useRealTimers();
  });

  it("closes a proposal's card on a click away or Esc, and opens it from the proposal", () => {
    const editor = createEditor();
    const note = addLessonAiNote(editor, { ...findText(editor, "Learners"), comment: "" });
    setLessonAiProposals(editor, [{ noteId: note.id, text: "Students", version: 1 }]);
    const proposal = editor.view.dom.querySelector(".lesson-ai-proposal");
    const proposalText = editor.view.dom.querySelector(".lesson-ai-proposal__text");
    if (!proposal || !proposalText) throw new Error("No proposal in the lesson");
    const isOpen = () => proposal.classList.contains("lesson-ai-proposal--open");

    expect(isOpen()).toBe(true);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(isOpen()).toBe(false);

    proposalText.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(isOpen()).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(isOpen()).toBe(false);
  });

  it("asks for more changes from the field on a proposal's card", () => {
    const onRefine = vi.fn();
    const editor = new Editor({
      extensions: contentViewerPlugins,
      content: "<p>Learners rarely read a lesson.</p>",
    });
    editor.registerPlugin(
      createLessonAiNotesPlugin({
        accept: "Accept",
        reject: "Reject",
        refine: { label: "Ask for changes", placeholder: "Even shorter", onRefine },
      }),
    );
    createdEditors.push(editor);
    const reactEditor = editor as unknown as ReactEditor;
    const note = addLessonAiNote(reactEditor, {
      ...findText(reactEditor, "Learners"),
      comment: "",
    });
    setLessonAiProposals(reactEditor, [{ noteId: note.id, text: "Students", version: 1 }]);

    const field = editor.view.dom.querySelector<HTMLTextAreaElement>(
      ".lesson-ai-proposal__refine-input",
    );
    if (!field) throw new Error("The proposal card has no refine field");
    field.value = "simpler";
    field.dispatchEvent(new Event("input"));
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    expect(onRefine).toHaveBeenCalledWith(note.id, "simpler");
  });
});

describe("addLessonWideNotes", () => {
  it("adds a note on each paragraph and quote with text, leaving headings and lists", () => {
    const editor = new Editor({
      extensions: contentViewerPlugins,
      content:
        "<h2>Title</h2><p>One.</p><p></p><ul><li><p>Item</p></li></ul><blockquote><p>Quote.</p></blockquote>",
    });
    editor.registerPlugin(createLessonAiNotesPlugin({ accept: "Accept", reject: "Reject" }));
    createdEditors.push(editor);

    const notes = addLessonWideNotes(editor as unknown as ReactEditor);

    expect(notes.map((note) => [note.scope, note.quote])).toEqual([
      ["lesson", "One."],
      ["lesson", "Quote."],
    ]);
    expect(getLessonAiNotes(editor as unknown as ReactEditor).notes).toHaveLength(2);
  });
});

describe("mockRewriteNotes", () => {
  it("shortens, simplifies, or rewords each note as its comment asks", () => {
    const notes = [
      {
        id: "one",
        quote: "Learners skim. They jump back. They come back later.",
        comment: "krócej",
      },
      { id: "two", quote: "Clear headings, short paragraphs.", comment: "prościej" },
      { id: "three", quote: "Learners", comment: "" },
      { id: "four", quote: "xyz", comment: "" },
    ];

    expect(mockRewriteNotes(notes, "")).toEqual([
      { noteId: "one", text: "Learners skim. They jump back.", version: 1 },
      { noteId: "two", text: "Clear headings.", version: 1 },
      { noteId: "three", text: "Students", version: 1 },
      { noteId: "four", text: "xyz (AI)", version: 1 },
    ]);
  });

  it("refines the proposals already made with the next request, one version up", () => {
    const notes = [
      { id: "one", quote: "Learners rarely read a lesson from top to bottom.", comment: "" },
    ];
    const first = mockRewriteNotes(notes, "");
    const second = mockRewriteNotes(notes, "krócej", first);

    expect(first).toEqual([
      {
        noteId: "one",
        text: "Students seldom go through a module from top to bottom.",
        version: 1,
      },
    ]);
    expect(second).toEqual([
      { noteId: "one", text: "Students seldom go through a module from.", version: 2 },
    ]);
  });
});
