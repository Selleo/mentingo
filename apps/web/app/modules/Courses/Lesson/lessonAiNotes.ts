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
  /** True while AI works on a request from the panel; the notes' text in the lesson shows it. */
  isWriting: boolean;
  /** Notes AI works on by themselves: a new comment, or a request on one proposal's card. */
  writingNoteIds: string[];
};

type LessonAiNotesAction =
  | { type: "addNote"; note: LessonAiNote }
  | { type: "removeNote"; noteId: string }
  | { type: "setProposals"; proposals: LessonAiProposal[] }
  | { type: "updateProposal"; proposal: LessonAiProposal }
  | { type: "rejectProposal"; noteId: string }
  | { type: "rejectAll" }
  | { type: "setWriting"; isWriting: boolean }
  | { type: "setNoteWriting"; noteId: string }
  | { type: "setNoteComment"; noteId: string; comment: string };

type LessonAiNotesLabels = {
  accept: string;
  reject: string;
  /** A field on the proposal to ask AI for more changes to it; left out, the proposal has none. */
  refine?: {
    label: string;
    placeholder: string;
    onRefine: (noteId: string, request: string) => void;
  };
};

export const LESSON_AI_NOTES_PLUGIN_KEY = new PluginKey<LessonAiNotesState>("lessonAiNotes");

export const LESSON_AI_NOTE_CLASS_NAME = "lesson-ai-note";

const EMPTY_STATE: LessonAiNotesState = {
  notes: [],
  proposals: [],
  isWriting: false,
  writingNoteIds: [],
};

const withoutNote = (noteIds: string[], noteId: string) => noteIds.filter((id) => id !== noteId);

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
        writingNoteIds: withoutNote(state.writingNoteIds, action.noteId),
      };
    case "setProposals":
      return { ...state, proposals: action.proposals, isWriting: false };
    case "updateProposal":
      return {
        ...state,
        proposals: [
          ...state.proposals.filter((proposal) => proposal.noteId !== action.proposal.noteId),
          action.proposal,
        ],
        writingNoteIds: withoutNote(state.writingNoteIds, action.proposal.noteId),
      };
    case "rejectProposal":
      return {
        ...state,
        proposals: state.proposals.filter((proposal) => proposal.noteId !== action.noteId),
      };
    case "rejectAll":
      return { ...state, proposals: [] };
    case "setWriting":
      return { ...state, isWriting: action.isWriting };
    case "setNoteComment":
      return {
        ...state,
        notes: state.notes.map((note) =>
          note.id === action.noteId ? { ...note, comment: action.comment } : note,
        ),
      };
    case "setNoteWriting":
      return {
        ...state,
        writingNoteIds: [...withoutNote(state.writingNoteIds, action.noteId), action.noteId],
      };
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
const ARROW_UP_ICON_PATH = "m5 12 7-7 7 7M12 19V5";

// A static icon (lucide's); labels are always added as text, never as markup.
const iconMarkup = (iconPath: string) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPath}"/></svg>`;

/** The field on a proposal's card to ask AI for more changes: Enter sends, Esc closes the card. */
const createRefineField = (
  noteId: string,
  { label, placeholder, onRefine }: NonNullable<LessonAiNotesLabels["refine"]>,
  closeCard: () => void,
) => {
  const field = document.createElement("span");
  field.className = "lesson-ai-proposal__refine";

  const textarea = document.createElement("textarea");
  textarea.rows = 2;
  textarea.placeholder = placeholder;
  textarea.setAttribute("aria-label", label);
  textarea.className = "lesson-ai-proposal__refine-input";

  const send = document.createElement("button");
  send.type = "button";
  send.disabled = true;
  send.className = "lesson-ai-proposal__send";
  send.setAttribute("aria-label", label);
  send.innerHTML = iconMarkup(ARROW_UP_ICON_PATH);

  const submit = () => {
    const request = textarea.value.trim();
    if (request) onRefine(noteId, request);
  };

  textarea.addEventListener("input", () => {
    send.disabled = !textarea.value.trim();
  });
  textarea.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      textarea.blur();
      closeCard();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      submit();
    }
  });
  send.addEventListener("mousedown", (event) => event.preventDefault());
  send.addEventListener("click", submit);

  field.append(textarea, send);
  return field;
};

const PROPOSAL_OPEN_CLASS_NAME = "lesson-ai-proposal--open";

// Listeners a proposal's card keeps on the page, removed when its widget goes away.
const proposalCleanups = new WeakMap<Node, () => void>();

/**
 * The proposal after its note's text, with a card above it: accept and reject, then a field to
 * ask for more changes. The card opens with a new proposal (or version) and closes on a click away
 * or Esc; a click on the proposal's text opens it again.
 */
const createProposalWidget = (
  view: EditorView,
  proposal: LessonAiProposal,
  labels: LessonAiNotesLabels,
) => {
  const widget = document.createElement("span");
  widget.className = `lesson-ai-proposal ${PROPOSAL_OPEN_CLASS_NAME}`;
  widget.contentEditable = "false";
  widget.dataset.noteId = proposal.noteId;

  const openCard = () => widget.classList.add(PROPOSAL_OPEN_CLASS_NAME);
  const closeCard = () => widget.classList.remove(PROPOSAL_OPEN_CLASS_NAME);

  const text = document.createElement("span");
  text.className = "lesson-ai-proposal__text";
  text.textContent = proposal.text;
  text.addEventListener("mousedown", (event) => event.preventDefault());
  text.addEventListener("click", openCard);
  widget.append(text);

  const card = document.createElement("span");
  card.className = "lesson-ai-proposal__card";
  widget.append(card);

  const actions = document.createElement("span");
  actions.className = "lesson-ai-proposal__actions";
  card.append(actions);

  const addButton = (
    label: string,
    iconPath: string,
    modifier: "accept" | "reject",
    onClick: () => void,
  ) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `lesson-ai-proposal__button lesson-ai-proposal__button--${modifier}`;
    button.innerHTML = iconMarkup(iconPath);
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

  if (labels.refine) card.append(createRefineField(proposal.noteId, labels.refine, closeCard));

  const handlePointerDown = (event: PointerEvent) => {
    if (event.target instanceof Node && widget.contains(event.target)) return;
    closeCard();
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") closeCard();
  };
  document.addEventListener("pointerdown", handlePointerDown);
  document.addEventListener("keydown", handleKeyDown);
  proposalCleanups.set(widget, () => {
    document.removeEventListener("pointerdown", handlePointerDown);
    document.removeEventListener("keydown", handleKeyDown);
  });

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
        const { notes, proposals, isWriting, writingNoteIds } = getLessonAiNotesState(state);
        if (!notes.length) return DecorationSet.empty;

        const decorations = notes.flatMap((note) => {
          const writingClassName =
            isWriting || writingNoteIds.includes(note.id)
              ? ` ${LESSON_AI_NOTE_CLASS_NAME}--writing`
              : "";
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
              key: `proposal-${note.id}-${proposal.version}-${proposal.text}`,
              side: 1,
              // Typing in the card's field belongs to the field, not to the lesson text.
              stopEvent: () => true,
              ignoreSelection: true,
              destroy: (node) => {
                proposalCleanups.get(node)?.();
                proposalCleanups.delete(node);
              },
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

/** Replaces a note's comment with the latest request about it, as the AI panel shows it. */
export const setLessonAiNoteComment = (editor: Editor, noteId: string, comment: string) =>
  dispatchAction(editor.view, { type: "setNoteComment", noteId, comment });

/** Marks one note as being worked on by AI, until its proposal comes. */
export const setLessonAiNoteWriting = (editor: Editor, noteId: string) =>
  dispatchAction(editor.view, { type: "setNoteWriting", noteId });

/** Adds or replaces one note's proposal (e.g. a refined version); the others stay as they are. */
export const updateLessonAiProposal = (editor: Editor, proposal: LessonAiProposal) =>
  dispatchAction(editor.view, { type: "updateProposal", proposal });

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
