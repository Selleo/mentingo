import { Plugin, PluginKey, Selection } from "@tiptap/pm/state";
import {
  FilePlus,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  ImageIcon,
  List,
  ListOrdered,
  TextQuote,
  Type,
  Video,
} from "lucide-react";
import { match } from "ts-pattern";

import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";

// Block actions run through the same TipTap transactions as normal typing.

export const TEXT_BLOCK_TYPES = [
  { value: "paragraph", icon: Type, labelKey: "richTextEditor.toolbar.format.paragraph" },
  { value: "h1", icon: Heading1, labelKey: "richTextEditor.toolbar.format.h1" },
  { value: "h2", icon: Heading2, labelKey: "richTextEditor.toolbar.format.h2" },
  { value: "h3", icon: Heading3, labelKey: "richTextEditor.toolbar.format.h3" },
  { value: "h4", icon: Heading4, labelKey: "richTextEditor.toolbar.format.h4" },
  { value: "blockquote", icon: TextQuote, labelKey: "studentLessonView.editMode.blockTypes.quote" },
] as const;

export const LIST_BLOCK_TYPES = [
  {
    value: "bulletList",
    icon: List,
    labelKey: "studentLessonView.editMode.blockTypes.bulletList",
  },
  {
    value: "orderedList",
    icon: ListOrdered,
    labelKey: "studentLessonView.editMode.blockTypes.orderedList",
  },
] as const;

export const MEDIA_BLOCK_TYPES = [
  { value: "image", icon: ImageIcon, labelKey: "studentLessonView.editMode.blockTypes.image" },
  { value: "video", icon: Video, labelKey: "studentLessonView.editMode.blockTypes.video" },
  {
    value: "assetLibrary",
    icon: FilePlus,
    labelKey: "studentLessonView.editMode.blockTypes.assetLibrary",
  },
] as const;

/** Types a text block can be switched between. */
export const SWITCHABLE_BLOCK_TYPES = [...TEXT_BLOCK_TYPES, ...LIST_BLOCK_TYPES];

export type SwitchableBlockType = (typeof SWITCHABLE_BLOCK_TYPES)[number]["value"];

export type BlockMoveDirection = "up" | "down";

const HEADING_LEVELS = { h1: 1, h2: 2, h3: 3, h4: 4 } as const;

/** Where a top-level block starts in the document, or null when there is no such block. */
const getBlockOffset = (doc: ProseMirrorNode, blockIndex: number): number | null => {
  if (blockIndex < 0 || blockIndex >= doc.childCount) return null;

  let offset = 0;
  for (let index = 0; index < blockIndex; index += 1) {
    offset += doc.child(index).nodeSize;
  }
  return offset;
};

/**
 * The text a block holds, from the start of its first text line to the end of its last one. The
 * ends have to be in text: a selection ending between list items would spill into the next block.
 */
export const getBlockTextRange = (block: ProseMirrorNode, offset: number) => {
  const contentStart = offset + 1;
  if (block.isTextblock) return { from: contentStart, to: contentStart + block.content.size };

  let from: number | null = null;
  let to = contentStart;
  block.descendants((node, position) => {
    if (!node.isTextblock) return true;

    const textStart = contentStart + position + 1;
    from ??= textStart;
    to = textStart + node.content.size;
    return false;
  });

  return { from: from ?? contentStart, to };
};

/** The switchable type of a block, or null for blocks that cannot change type (media). */
export const getSwitchableBlockType = (node: ProseMirrorNode): SwitchableBlockType | null =>
  match(node.type.name)
    .with("paragraph", () => "paragraph" as const)
    .with("heading", () =>
      match(node.attrs.level)
        .with(1, () => "h1" as const)
        .with(2, () => "h2" as const)
        .with(3, () => "h3" as const)
        .with(4, () => "h4" as const)
        .otherwise(() => null),
    )
    .with("bulletList", () => "bulletList" as const)
    .with("orderedList", () => "orderedList" as const)
    .with("blockquote", () => "blockquote" as const)
    .otherwise(() => null);

/**
 * Selects all the text of a block and returns its range, or null for a block with no text. The
 * editor does not take focus, so a comment field opened for the block can keep it.
 */
export const selectBlockText = (editor: Editor, blockIndex: number) => {
  const { doc } = editor.state;
  const offset = getBlockOffset(doc, blockIndex);
  if (offset === null) return null;

  const textRange = getBlockTextRange(doc.child(blockIndex), offset);
  if (textRange.from >= textRange.to) return null;

  editor.commands.setTextSelection(textRange);
  return textRange;
};

export const getBlockNode = (editor: Editor, blockIndex: number): ProseMirrorNode | null => {
  const { doc } = editor.state;
  return blockIndex >= 0 && blockIndex < doc.childCount ? doc.child(blockIndex) : null;
};

export const deleteBlock = (editor: Editor, blockIndex: number) => {
  const { doc, tr } = editor.state;
  const offset = getBlockOffset(doc, blockIndex);
  if (offset === null) return;

  editor.view.dispatch(tr.delete(offset, offset + doc.child(blockIndex).nodeSize));
  // Back to the lesson text, so Cmd/Ctrl+Z brings the block back.
  editor.view.focus();
};

/** Swaps a block with its neighbour. Returns the block's new index. */
export const moveBlock = (
  editor: Editor,
  blockIndex: number,
  direction: BlockMoveDirection,
): number => {
  const { doc, tr } = editor.state;
  const targetIndex = direction === "up" ? blockIndex - 1 : blockIndex + 1;
  const offset = getBlockOffset(doc, blockIndex);
  if (offset === null || targetIndex < 0 || targetIndex >= doc.childCount) return blockIndex;

  const block = doc.child(blockIndex);
  const blockEnd = offset + block.nodeSize;

  if (direction === "up") {
    const targetOffset = getBlockOffset(doc, targetIndex) ?? offset;
    editor.view.dispatch(tr.delete(offset, blockEnd).insert(targetOffset, block));
  } else {
    const neighbourEnd = blockEnd + doc.child(targetIndex).nodeSize;
    editor.view.dispatch(tr.insert(neighbourEnd, block).delete(offset, blockEnd));
  }

  editor.view.focus();
  return targetIndex;
};

export const setBlockType = (
  editor: Editor,
  blockIndex: number,
  blockType: SwitchableBlockType,
) => {
  const { doc } = editor.state;
  const offset = getBlockOffset(doc, blockIndex);
  if (offset === null) return;

  const block = doc.child(blockIndex);
  const currentType = getSwitchableBlockType(block);
  if (currentType === null || currentType === blockType) return;

  // Select the block's text, from its first line to its last, so list commands act on every item.
  const textRange = getBlockTextRange(block, offset);
  const chain = editor.chain().focus().setTextSelection(textRange);

  // A list becoming text is unwrapped first; list to list is switched by the list command itself.
  const isTargetList = blockType === "bulletList" || blockType === "orderedList";
  if (!isTargetList && currentType === "bulletList") chain.toggleBulletList();
  if (!isTargetList && currentType === "orderedList") chain.toggleOrderedList();
  // A quote is unwrapped before it becomes anything else.
  if (currentType === "blockquote") chain.toggleBlockquote();

  match(blockType)
    .with("paragraph", () => chain.setParagraph())
    .with("h1", "h2", "h3", "h4", (heading) => chain.setHeading({ level: HEADING_LEVELS[heading] }))
    .with("bulletList", () => chain.toggleBulletList())
    .with("orderedList", () => chain.toggleOrderedList())
    .with("blockquote", () => chain.setParagraph().setBlockquote())
    .exhaustive()
    .run();

  // The whole block was selected only for the command: leave the cursor at its end instead.
  editor.commands.setTextSelection(editor.state.selection.to);
};

/**
 * Puts new text in a block. A text block keeps its type (a heading stays a heading); a list or a
 * quote becomes a paragraph, since the text no longer follows its items.
 */
export const replaceBlockText = (editor: Editor, blockIndex: number, text: string) => {
  const { doc, schema, tr } = editor.state;
  const offset = getBlockOffset(doc, blockIndex);
  if (offset === null) return;

  const block = doc.child(blockIndex);
  if (block.isTextblock) {
    const contentStart = offset + 1;
    editor.view.dispatch(tr.insertText(text, contentStart, contentStart + block.content.size));
  } else {
    const paragraph = schema.nodes.paragraph.create(null, text ? schema.text(text) : null);
    editor.view.dispatch(tr.replaceWith(offset, offset + block.nodeSize, paragraph));
  }
  editor.view.focus();
};

/** Puts new text in place of a range of the lesson text, e.g. the editor's selection. */
export const replaceTextRange = (editor: Editor, from: number, to: number, text: string) => {
  editor.view.dispatch(editor.state.tr.insertText(text, from, to));
  editor.view.focus();
};

/** Index of the top-level block that holds a position in the lesson text. */
export const getBlockIndexAt = (editor: Editor, position: number) =>
  editor.state.doc.resolve(position).index(0);

/** Adds a paragraph with the text right below a block. */
export const insertParagraphAfter = (editor: Editor, blockIndex: number, text: string) => {
  const { doc, schema, tr } = editor.state;
  const offset = getBlockOffset(doc, blockIndex);
  if (offset === null) return;

  const paragraph = schema.nodes.paragraph.create(null, text ? schema.text(text) : null);
  editor.view.dispatch(tr.insert(offset + doc.child(blockIndex).nodeSize, paragraph));
  editor.view.focus();
};

export type InsertableBlockType = SwitchableBlockType | (typeof MEDIA_BLOCK_TYPES)[number]["value"];

/** Resolve the user's chosen gap or media block only after the picker is confirmed. */
export function mediaInsertionRange(editor: Editor, index: number, replace: boolean) {
  if (editor.isDestroyed || !editor.isEditable) return null;
  const { doc } = editor.state;
  const from = !replace && index === doc.childCount ? doc.content.size : getBlockOffset(doc, index);
  if (from === null) return null;
  if (!replace) return { from, to: from };
  const block = doc.child(index);
  if (!block.isAtom || !block.attrs.src) return null;
  return { from, to: from + block.nodeSize };
}

/** Adds a text block at a gap and places the cursor inside it. */
export const insertBlockAt = (editor: Editor, gapIndex: number, blockType: SwitchableBlockType) => {
  const { doc, schema, tr } = editor.state;
  const blockIndex = Math.min(Math.max(gapIndex, 0), doc.childCount);
  const position =
    blockIndex === doc.childCount ? doc.content.size : (getBlockOffset(doc, blockIndex) ?? 0);

  editor.view.dispatch(tr.insert(position, schema.nodes.paragraph.create()));
  editor
    .chain()
    .focus()
    .setTextSelection(position + 1)
    .run();
  const switchableType = SWITCHABLE_BLOCK_TYPES.find(({ value }) => value === blockType)?.value;
  if (switchableType && switchableType !== "paragraph") {
    // Empty blocks have no text to select, so switch the type at the cursor.
    match(switchableType)
      .with("h1", "h2", "h3", "h4", (heading) =>
        editor.chain().setHeading({ level: HEADING_LEVELS[heading] }).run(),
      )
      .with("blockquote", () => editor.chain().setBlockquote().run())
      .with("bulletList", () => editor.chain().toggleBulletList().run())
      .with("orderedList", () => editor.chain().toggleOrderedList().run())
      .exhaustive();
  }
};

export const KEEP_BLOCKS_PLUGIN_KEY = new PluginKey("lessonKeepBlocks");

/**
 * Keeps blocks apart while typing: Backspace at the start of a block and Delete at its end do not
 * merge it into its neighbour, so emptying a block leaves it with its placeholder. Pressing
 * Backspace or Delete again in that empty block removes it; the cursor goes to the end of the
 * block above (Backspace) or the start of the block below (Delete). The last block always stays.
 */
export const createKeepBlocksPlugin = () =>
  new Plugin({
    key: KEEP_BLOCKS_PLUGIN_KEY,
    props: {
      handleKeyDown: (view, event) => {
        if (event.key !== "Backspace" && event.key !== "Delete") return false;

        const { empty, $from } = view.state.selection;
        // Only a cursor directly in a top-level text block; lists keep their own key handling.
        if (!empty || $from.depth !== 1 || !$from.parent.isTextblock) return false;

        const isBackspace = event.key === "Backspace";
        if ($from.parent.content.size > 0) {
          return isBackspace
            ? $from.parentOffset === 0
            : $from.parentOffset === $from.parent.content.size;
        }

        const { doc } = view.state;
        if (doc.childCount === 1) return true;

        const blockIndex = $from.index(0);
        const blockStart = $from.before(1);
        const transaction = view.state.tr.delete(blockStart, $from.after(1));
        const hasBlockAbove = blockIndex > 0;
        // Near the removed block: the end of the one above, or the start of the one below.
        const cursorPosition =
          isBackspace && hasBlockAbove
            ? Selection.near(transaction.doc.resolve(blockStart), -1)
            : Selection.near(transaction.doc.resolve(blockStart), 1);
        view.dispatch(transaction.setSelection(cursorPosition).scrollIntoView());
        return true;
      },
    },
  });
