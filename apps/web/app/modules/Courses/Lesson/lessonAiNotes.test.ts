import { Editor } from "@tiptap/core";

import { contentViewerPlugins } from "~/components/RichText/plugins";

import { mockRewriteNotes } from "./lessonAiMock";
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

    expect(getLessonAiNotes(editor)).toEqual({ notes: [], proposals: [], isWriting: false });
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
