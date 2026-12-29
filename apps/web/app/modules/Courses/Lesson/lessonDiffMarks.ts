import { sanitizeRichText } from "@repo/shared";
import { DOMParser as SchemaParser, DOMSerializer } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { diffBlocks, diffWords } from "~/modules/CourseAuthoring/review/contentDiff";
import {
  BLOCK_DIFF_STATUS,
  WORD_DIFF_TYPE,
} from "~/modules/CourseAuthoring/review/curriculumReview.constants";
import {
  ADDED_WORDS_CLASS_NAME,
  REMOVED_WORDS_CLASS_NAME,
} from "~/modules/CourseAuthoring/review/DiffText";

import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";
import type { ContentBlock } from "~/modules/CourseAuthoring/review/contentDiff";

export const LESSON_DIFF_PLUGIN_KEY = new PluginKey<DecorationSet>("lessonDiff");

const ADDED_BLOCK_CLASS_NAME = "rounded-md bg-success-50 ring-4 ring-success-50";
const REMOVED_BLOCK_CLASS_NAME =
  "my-mds-12 block rounded-md bg-error-50 text-error-700 ring-4 ring-error-50 [&_*]:!my-0 [&_*]:!text-error-700 [&_img]:opacity-60";

type LessonBlock = ContentBlock & { node: ProseMirrorNode; position: number };

/** Text lines and media in reading order, so a change inside a list marks only its item. */
const collectBlocks = (doc: ProseMirrorNode) => {
  const serializer = DOMSerializer.fromSchema(doc.type.schema);
  const blocks: LessonBlock[] = [];
  doc.descendants((node, position) => {
    if (!node.isTextblock && !(node.isBlock && node.isAtom)) return true;
    const container = document.createElement("div");
    container.append(serializer.serializeNode(node));
    const id = node.attrs.authoringBlockId;
    blocks.push({
      id: typeof id === "string" ? id : null,
      html: container.innerHTML,
      text: node.textContent.replace(/\s+/g, " ").trim(),
      node,
      position,
    });
    return false;
  });
  return blocks;
};

const removedWords = (text: string) => () => {
  const element = document.createElement("del");
  element.className = REMOVED_WORDS_CLASS_NAME;
  element.textContent = text;
  return element;
};

const removedBlock =
  ({ node, html, text }: LessonBlock, removedMediaLabel: string) =>
  () => {
    const element = document.createElement("del");
    element.className = REMOVED_BLOCK_CLASS_NAME;
    if (text || node.type.name === "image") element.innerHTML = html;
    else element.textContent = removedMediaLabel;
    return element;
  };

// One character per inline leaf keeps text offsets equal to positions in the document.
const lineText = (node: ProseMirrorNode) => node.textBetween(0, node.content.size, "", "\n");

const markWords = (before: LessonBlock, after: LessonBlock) => {
  const text = lineText(after.node);
  const words = [...text.matchAll(/\S+/g)].map((word) => ({
    from: word.index,
    to: word.index + word[0].length,
  }));
  const lineStart = after.position + 1;
  const marks: Decoration[] = [];
  let nextWord = 0;

  diffWords(lineText(before.node), text).forEach((part) => {
    if (part.type === WORD_DIFF_TYPE.REMOVED) {
      const offset = words[nextWord]?.from ?? text.length;
      marks.push(
        Decoration.widget(lineStart + offset, removedWords(part.text), {
          side: -1,
          key: `removed-${offset}-${part.text}`,
        }),
      );
      return;
    }
    const partWords = words.slice(nextWord, nextWord + (part.text.match(/\S+/g)?.length ?? 0));
    const [firstWord] = partWords;
    const lastWord = partWords.at(-1);
    nextWord += partWords.length;
    if (part.type === WORD_DIFF_TYPE.ADDED && firstWord && lastWord)
      marks.push(
        Decoration.inline(lineStart + firstWord.from, lineStart + lastWord.to, {
          nodeName: "ins",
          class: `${ADDED_WORDS_CLASS_NAME} no-underline`,
        }),
      );
  });
  return marks;
};

const createMarks = (doc: ProseMirrorNode, saved: ProseMirrorNode, removedMediaLabel: string) => {
  const marks: Decoration[] = [];
  const removed: LessonBlock[] = [];
  const placeRemoved = (position: number) =>
    removed.splice(0).forEach((block, index) =>
      marks.push(
        Decoration.widget(position, removedBlock(block, removedMediaLabel), {
          side: -1,
          key: `removed-block-${position}-${index}-${block.html}`,
        }),
      ),
    );
  const markAdded = ({ position, node }: LessonBlock) =>
    marks.push(
      Decoration.node(position, position + node.nodeSize, { class: ADDED_BLOCK_CLASS_NAME }),
    );

  diffBlocks(collectBlocks(saved), collectBlocks(doc)).forEach((entry) => {
    if (entry.status === BLOCK_DIFF_STATUS.REMOVED) {
      removed.push(entry.before);
      return;
    }
    const { after } = entry;
    if (entry.status === BLOCK_DIFF_STATUS.MODIFIED) {
      const { before } = entry;
      const isSameText = before.text === after.text;
      if (before.node.isTextblock && after.node.isTextblock && !isSameText) {
        marks.push(...markWords(before, after));
      } else {
        // Media and formatting have no words to compare, so both versions are shown.
        removed.push(before);
        markAdded(after);
      }
    }
    placeRemoved(after.position);
    if (entry.status === BLOCK_DIFF_STATUS.ADDED) markAdded(after);
  });
  placeRemoved(doc.content.size);
  return DecorationSet.create(doc, marks);
};

/** Marks how the open lesson differs from its saved version, without changing the lesson. */
export const createLessonDiffPlugin = (
  editor: Editor,
  savedContent: string,
  removedMediaLabel: string,
) => {
  const container = document.createElement("div");
  container.innerHTML = sanitizeRichText(savedContent);
  const saved = SchemaParser.fromSchema(editor.schema).parse(container);

  return new Plugin<DecorationSet>({
    key: LESSON_DIFF_PLUGIN_KEY,
    state: {
      init: (_config, state) => createMarks(state.doc, saved, removedMediaLabel),
      apply: (transaction, marks) =>
        transaction.docChanged ? createMarks(transaction.doc, saved, removedMediaLabel) : marks,
    },
    props: { decorations: (state) => LESSON_DIFF_PLUGIN_KEY.getState(state) },
  });
};
