import {
  VIDEO_NODE_TYPE,
  normalizeVideoEmbedAttributes,
} from "~/components/RichText/extensions/utils/video";

import type { HeadingLevel } from "./lessonEditMode.constants";
import type { Editor } from "@tiptap/core";

/** Document position before (`placement: "before"`) or after the top-level block at `blockIndex`. */
export function getTopLevelBlockBoundary(
  editor: Editor,
  blockIndex: number,
  placement: "before" | "after",
) {
  let boundary = 0;

  editor.state.doc.forEach((node, offset, index) => {
    if (index !== blockIndex) return;
    boundary = placement === "before" ? offset : offset + node.nodeSize;
  });

  return boundary;
}

/** Index of the top-level block that renders `blockElement`, or null when it is not in the doc. */
export function getTopLevelBlockIndex(editor: Editor, blockElement: Element) {
  try {
    const position = editor.view.posAtDOM(blockElement, 0);
    const resolvedPosition = editor.state.doc.resolve(position);
    return resolvedPosition.index(0);
  } catch {
    return null;
  }
}

export function insertHeadingAt(editor: Editor, position: number, level: HeadingLevel) {
  return editor
    .chain()
    .focus()
    .insertContentAt(position, { type: "heading", attrs: { level } })
    .setTextSelection(position + 1)
    .run();
}

export function insertExternalVideoAt(editor: Editor, position: number, url: string) {
  const attrs = normalizeVideoEmbedAttributes({ src: url, sourceType: "external" });
  if (!attrs.src) return false;

  return editor.chain().focus().insertContentAt(position, { type: VIDEO_NODE_TYPE, attrs }).run();
}
