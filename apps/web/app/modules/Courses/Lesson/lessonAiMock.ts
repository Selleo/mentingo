import {
  getLessonAiNotes,
  setLessonAiNoteComment,
  setLessonAiNoteWriting,
  updateLessonAiProposal,
} from "./lessonAiNotes";

import type { Editor } from "@tiptap/react";

// Stand-in for AI in the lesson edit mode mock: quick, visible rewrites so the flow can be tried.
// The team replaces this with a real AI call.

/** How long the mock pretends AI is writing (ms). */
export const MOCK_WRITING_TIME = 1800;

const splitSentences = (text: string) =>
  text
    .match(/[^.!?]+[.!?]*/g)
    ?.map((sentence) => sentence.trim())
    .filter(Boolean) ?? [text];

const SYNONYMS: Record<string, string> = {
  learners: "students",
  rarely: "seldom",
  short: "brief",
  clear: "plain",
  help: "let",
  find: "spot",
  skim: "scan",
  good: "strong",
  structure: "shape",
  building: "core",
  matters: "counts",
  lesson: "module",
  lessons: "modules",
  read: "go through",
};

const keepCase = (original: string, replacement: string) =>
  original[0] === original[0].toUpperCase()
    ? replacement[0].toUpperCase() + replacement.slice(1)
    : replacement;

const swapWords = (text: string) =>
  text.replace(/[A-Za-z]+/g, (word) => {
    const replacement = SYNONYMS[word.toLowerCase()];
    return replacement ? keepCase(word, replacement) : word;
  });

// Fewest words a shortened sentence keeps.
const MIN_SHORT_WORDS = 3;

const shorten = (text: string) => {
  const sentences = splitSentences(text);
  if (sentences.length > 1) {
    return sentences.slice(0, Math.ceil(sentences.length / 2)).join(" ");
  }
  // One sentence: keep about two thirds of its words, so each round is visibly shorter.
  const words = text.replace(/[.!?]*$/, "").split(" ");
  if (words.length <= MIN_SHORT_WORDS) return text;
  const keptWords = Math.max(MIN_SHORT_WORDS, Math.ceil((words.length * 2) / 3));
  return `${words
    .slice(0, keptWords)
    .join(" ")
    .replace(/[,;:]$/, "")}.`;
};

const expand = (text: string) => `${text} This makes the lesson easier to follow.`;

const simplify = (text: string) =>
  splitSentences(text)
    .map((sentence) => sentence.split(",")[0].replace(/[.!?]*$/, "."))
    .join(" ");

const REQUEST_RULES: { pattern: RegExp; rewrite: (text: string) => string }[] = [
  { pattern: /kró|short|kürz|krat|zkrá|trump/i, rewrite: shorten },
  { pattern: /prost|proś|upro|simpl|einfach|jednodu|papras/i, rewrite: simplify },
  { pattern: /rozwi|dłuż|więcej|expand|longer|erweiter|rozši|išpl/i, rewrite: expand },
];

const AI_MARK = " (AI)";

/** Rewrites a piece of lesson text as asked: shorter, simpler, or reworded. */
export const mockRewrite = (text: string, request: string): string => {
  const tidy = text.replace(/\s+/g, " ").trim();
  const rule = REQUEST_RULES.find(({ pattern }) => pattern.test(request));
  const rewritten = rule ? rule.rewrite(tidy) : tidy;
  const reworded = rewritten === tidy ? swapWords(tidy) : rewritten;
  // Always show some change, so a proposal never looks the same as the text it replaces.
  if (reworded !== tidy || tidy.endsWith(AI_MARK)) return reworded;
  return `${tidy}${AI_MARK}`;
};

type NoteToRewrite = { id: string; quote: string; comment: string };
type ProposalToRefine = { noteId: string; text: string; version: number };

/**
 * One proposal per note. The first round rewrites the noted text as its comment and the general
 * request ask. Later rounds refine the proposal already in the lesson with the new request (or the
 * comment again, when the request is empty), and count up its version.
 */
export const mockRewriteNotes = (
  notes: NoteToRewrite[],
  instruction: string,
  currentProposals: ProposalToRefine[] = [],
) =>
  notes.map((note) => {
    const current = currentProposals.find((proposal) => proposal.noteId === note.id);
    if (!current) {
      return {
        noteId: note.id,
        text: mockRewrite(note.quote, `${note.comment} ${instruction}`),
        version: 1,
      };
    }
    return {
      noteId: note.id,
      text: mockRewrite(current.text, instruction.trim() || note.comment),
      version: current.version + 1,
    };
  });

/**
 * AI starts on one note at once: a new comment gets its first proposal, and a request from a
 * proposal's card gets the next version of that proposal, and becomes the note's comment in the
 * AI panel. The note's text shows AI working.
 */
export const runLessonAiOnNote = (editor: Editor, noteId: string, request = "") => {
  if (request.trim()) setLessonAiNoteComment(editor, noteId, request.trim());
  setLessonAiNoteWriting(editor, noteId);
  window.setTimeout(() => {
    if (editor.isDestroyed) return;
    const { notes, proposals } = getLessonAiNotes(editor);
    const note = notes.find((candidate) => candidate.id === noteId);
    // The note was removed (or its text deleted) while AI was writing.
    if (!note) return;
    const [proposal] = mockRewriteNotes(
      [note],
      request,
      proposals.filter((candidate) => candidate.noteId === noteId),
    );
    updateLessonAiProposal(editor, proposal);
  }, MOCK_WRITING_TIME);
};
