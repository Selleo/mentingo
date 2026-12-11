import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { getBlockTextRange } from "./lessonBlocks";

import type { EditorState, Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/react";

// Notes for AI in the lesson edit mode mock. A note is a comment on a piece of lesson text; the
// notes go to AI together, and AI answers with a proposal per note that the author accepts or
// rejects in the text. Notes follow their text while the lesson is edited. Nothing is saved yet.

export type LessonAiNote = {
  id: string;
  /** "selection": a comment on text the author picked; "lesson": a paragraph of a whole-lesson request. */
  scope: "selection" | "lesson";
  from: number;
  to: number;
  /** The noted text, as it was when the note was added. */
  quote: string;
  comment: string;
};

export type LessonAiProposal = {
  noteId: string;
  text: string;
  /** 1 for AI's first answer, counting up each time the author asks AI to refine it. */
  version: number;
};

type LessonAiNotesState = {
  notes: LessonAiNote[];
  proposals: LessonAiProposal[];
  /** True while AI works on the notes; their text in the lesson shows it. */
  isWriting: boolean;
};

type LessonAiNotesAction =
  | { type: "addNote"; note: LessonAiNote }
  | { type: "removeNote"; noteId: string }
  | { type: "setProposals"; proposals: LessonAiProposal[] }
  | { type: "rejectProposal"; noteId: string }
  | { type: "rejectAll" }
  | { type: "setWriting"; isWriting: boolean };

type LessonAiNotesLabels = { accept: string; reject: string };

export const LESSON_AI_NOTES_PLUGIN_KEY = new PluginKey<LessonAiNotesState>("lessonAiNotes");

export const LESSON_AI_NOTE_CLASS_NAME = "lesson-ai-note";

const EMPTY_STATE: LessonAiNotesState = { notes: [], proposals: [], isWriting: false };

const mapNotes = (notes: LessonAiNote[], transaction: Transaction) =>
  notes
    .map((note) => ({
      ...note,
      from: transaction.mapping.map(note.from, 1),
      to: transaction.mapping.map(note.to, -1),
    }))
    // A note whose text was deleted goes away.
    .filter((note) => note.from < note.to);

const applyAction = (
  state: LessonAiNotesState,
  action: LessonAiNotesAction,
): LessonAiNotesState => {
  switch (action.type) {
    case "addNote":
      return { ...state, notes: [...state.notes, action.note] };
    case "removeNote":
      return {
        ...state,
        notes: state.notes.filter((note) => note.id !== action.noteId),
        proposals: state.proposals.filter((proposal) => proposal.noteId !== action.noteId),
      };
    case "setProposals":
      return { ...state, proposals: action.proposals, isWriting: false };
    case "rejectProposal":
      return {
        ...state,
        proposals: state.proposals.filter((proposal) => proposal.noteId !== action.noteId),
      };
    case "rejectAll":
      return { ...state, proposals: [] };
    case "setWriting":
      return { ...state, isWriting: action.isWriting };
  }
};

export const getLessonAiNotesState = (state: EditorState) =>
  LESSON_AI_NOTES_PLUGIN_KEY.getState(state) ?? EMPTY_STATE;

const dispatchAction = (view: EditorView, action: LessonAiNotesAction) => {
  view.dispatch(view.state.tr.setMeta(LESSON_AI_NOTES_PLUGIN_KEY, action));
};

/** Puts a proposal's text in place of its note's text; the note is done and goes away. */
const acceptProposalInView = (view: EditorView, noteId: string) => {
  const { notes, proposals } = getLessonAiNotesState(view.state);
  const note = notes.find((candidate) => candidate.id === noteId);
  const proposal = proposals.find((candidate) => candidate.noteId === noteId);
  if (!note || !proposal) return;

  view.dispatch(
    view.state.tr
      .insertText(proposal.text, note.from, note.to)
      .setMeta(LESSON_AI_NOTES_PLUGIN_KEY, { type: "removeNote", noteId }),
  );
};

const CHECK_ICON_PATH = "M20 6 9 17l-5-5";
const X_ICON_PATH = "M18 6 6 18M6 6l12 12";

const createProposalWidget = (
  view: EditorView,
  proposal: LessonAiProposal,
  labels: LessonAiNotesLabels,
) => {
  const widget = document.createElement("span");
  widget.className = "lesson-ai-proposal";
  widget.contentEditable = "false";
  widget.dataset.noteId = proposal.noteId;

  const text = document.createElement("span");
  text.className = "lesson-ai-proposal__text";
  text.textContent = proposal.text;
  widget.append(text);

  const actions = document.createElement("span");
  actions.className = "lesson-ai-proposal__actions";
  widget.append(actions);

  const addButton = (
    label: string,
    iconPath: string,
    modifier: "accept" | "reject",
    onClick: () => void,
  ) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `lesson-ai-proposal__button lesson-ai-proposal__button--${modifier}`;
    // A static icon (lucide's check or x); the label is added as text, never as markup.
    button.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPath}"/></svg>`;
    button.append(label);
    // Keeps the cursor where it is; the click itself does the work.
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", onClick);
    actions.append(button);
  };

  addButton(labels.accept, CHECK_ICON_PATH, "accept", () =>
    acceptProposalInView(view, proposal.noteId),
  );
  addButton(labels.reject, X_ICON_PATH, "reject", () =>
    dispatchAction(view, { type: "rejectProposal", noteId: proposal.noteId }),
  );

  return widget;
};

export const createLessonAiNotesPlugin = (labels: LessonAiNotesLabels) =>
  new Plugin<LessonAiNotesState>({
    key: LESSON_AI_NOTES_PLUGIN_KEY,
    state: {
      init: () => EMPTY_STATE,
      apply: (transaction, current) => {
        const mapped = transaction.docChanged
          ? { ...current, notes: mapNotes(current.notes, transaction) }
          : current;
        const action = transaction.getMeta(LESSON_AI_NOTES_PLUGIN_KEY) as
          | LessonAiNotesAction
          | undefined;
        const next = action ? applyAction(mapped, action) : mapped;
        // A proposal lives only as long as its note.
        const noteIds = new Set(next.notes.map((note) => note.id));
        const proposals = next.proposals.filter((proposal) => noteIds.has(proposal.noteId));
        return proposals.length === next.proposals.length ? next : { ...next, proposals };
      },
    },
    props: {
      decorations: (state) => {
        const { notes, proposals, isWriting } = getLessonAiNotesState(state);
        if (!notes.length) return DecorationSet.empty;
        const writingClassName = isWriting ? ` ${LESSON_AI_NOTE_CLASS_NAME}--writing` : "";

        const decorations = notes.flatMap((note) => {
          const proposal = proposals.find((candidate) => candidate.noteId === note.id);
          const attributes = { "data-note-id": note.id };
          if (!proposal) {
            return [
              Decoration.inline(note.from, note.to, {
                ...attributes,
                class: `${LESSON_AI_NOTE_CLASS_NAME}${writingClassName}`,
              }),
            ];
          }
          return [
            Decoration.inline(note.from, note.to, {
              ...attributes,
              class: `${LESSON_AI_NOTE_CLASS_NAME} ${LESSON_AI_NOTE_CLASS_NAME}--replaced${writingClassName}`,
            }),
            Decoration.widget(note.to, (view) => createProposalWidget(view, proposal, labels), {
              key: `proposal-${note.id}-${proposal.text}`,
              side: 1,
            }),
          ];
        });
        return DecorationSet.create(state.doc, decorations);
      },
    },
  });

// Editor-level actions for the lesson AI panel and the comment popover.

export const getLessonAiNotes = (editor: Editor) => getLessonAiNotesState(editor.state);

export const addLessonAiNote = (
  editor: Editor,
  { from, to, comment }: { from: number; to: number; comment: string },
) => {
  const quote = editor.state.doc.textBetween(from, to, " ");
  const note: LessonAiNote = {
    id: crypto.randomUUID(),
    scope: "selection",
    from,
    to,
    quote,
    comment,
  };
  dispatchAction(editor.view, { type: "addNote", note });
  return note;
};

// Blocks a whole-lesson request rewrites: running text. Headings, lists and media stay as they are.
const LESSON_WIDE_BLOCK_TYPES = new Set(["paragraph", "blockquote"]);

/**
 * A request about the whole lesson: one note per paragraph or quote that has text, so AI's answer
 * comes back as a proposal on each of them. Returns the notes added.
 */
export const addLessonWideNotes = (editor: Editor) => {
  const { doc } = editor.state;
  const notes: LessonAiNote[] = [];
  doc.forEach((block, offset) => {
    if (!LESSON_WIDE_BLOCK_TYPES.has(block.type.name) || !block.textContent.trim()) return;
    const { from, to } = getBlockTextRange(block, offset);
    notes.push({
      id: crypto.randomUUID(),
      scope: "lesson",
      from,
      to,
      quote: doc.textBetween(from, to, " "),
      comment: "",
    });
  });
  notes.forEach((note) => dispatchAction(editor.view, { type: "addNote", note }));
  return notes;
};

/** Removes every note of a whole-lesson request, with its proposals. */
export const removeLessonWideNotes = (editor: Editor) =>
  getLessonAiNotesState(editor.state)
    .notes.filter((note) => note.scope === "lesson")
    .forEach((note) => removeLessonAiNote(editor, note.id));

export const removeLessonAiNote = (editor: Editor, noteId: string) =>
  dispatchAction(editor.view, { type: "removeNote", noteId });

export const setLessonAiProposals = (editor: Editor, proposals: LessonAiProposal[]) =>
  dispatchAction(editor.view, { type: "setProposals", proposals });

export const acceptLessonAiProposal = (editor: Editor, noteId: string) =>
  acceptProposalInView(editor.view, noteId);

export const rejectLessonAiProposal = (editor: Editor, noteId: string) =>
  dispatchAction(editor.view, { type: "rejectProposal", noteId });

/** Accepts every proposal in one step, so one undo brings all the old text back. */
export const acceptAllLessonAiProposals = (editor: Editor) => {
  const { notes, proposals } = getLessonAiNotesState(editor.state);
  const transaction = editor.state.tr;
  // From the end of the lesson back, so earlier replacements do not shift later positions.
  const notesWithProposals = notes
    .map((note) => ({
      note,
      proposal: proposals.find((candidate) => candidate.noteId === note.id),
    }))
    .filter(
      (entry): entry is { note: LessonAiNote; proposal: LessonAiProposal } =>
        entry.proposal !== undefined,
    )
    .sort((first, second) => second.note.from - first.note.from);
  if (!notesWithProposals.length) return;

  notesWithProposals.forEach(({ note, proposal }) => {
    transaction.insertText(proposal.text, note.from, note.to);
  });
  editor.view.dispatch(transaction);
  notesWithProposals.forEach(({ note }) => removeLessonAiNote(editor, note.id));
};

/** Marks the notes as being worked on by AI, or done (setting proposals also ends it). */
export const setLessonAiWriting = (editor: Editor, isWriting: boolean) =>
  dispatchAction(editor.view, { type: "setWriting", isWriting });

export const rejectAllLessonAiProposals = (editor: Editor) =>
  dispatchAction(editor.view, { type: "rejectAll" });

/** Scrolls the lesson to a note's text. */
export const scrollToLessonAiNote = (editor: Editor, noteId: string) => {
  const element = editor.view.dom.querySelector(`[data-note-id="${noteId}"]`);
  element?.scrollIntoView({ behavior: "smooth", block: "center" });
};
