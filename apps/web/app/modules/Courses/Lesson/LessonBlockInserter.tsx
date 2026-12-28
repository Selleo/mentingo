import { ALLOWED_LESSON_IMAGE_FILE_TYPES, ALLOWED_VIDEO_FILE_TYPES } from "@repo/shared";
import { MessageSquarePlus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  AssetLibraryDialog,
  type AssetLibraryConfig,
} from "~/components/RichText/components/AssetLibraryDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { RICH_TEXT_LESSON_ACCEPTED_FILE_TYPES } from "~/hooks/buildRichTextFileUploadHandler";
import { lessonPrototypeEnabled } from "~/modules/Courses/Lesson/lessonPrototype";

import { RICH_TEXT_HANDLES } from "../../../../e2e/data/common/handles";
import { LEARNING_HANDLES, LESSON_PROTOTYPE_HANDLES } from "../../../../e2e/data/learning/handles";

import { runLessonAiOnNote } from "./lessonAiMock";
import {
  LESSON_AI_NOTES_PLUGIN_KEY,
  addLessonAiNote,
  createLessonAiNotesPlugin,
} from "./lessonAiNotes";
import {
  KEEP_BLOCKS_PLUGIN_KEY,
  insertBlockAt,
  MEDIA_BLOCK_TYPES,
  LIST_BLOCK_TYPES,
  TEXT_BLOCK_TYPES,
  createKeepBlocksPlugin,
  deleteBlock,
  getBlockNode,
  mediaInsertionRange,
  getSwitchableBlockType,
  moveBlock,
  selectBlockText,
  setBlockType,
} from "./lessonBlocks";
import {
  BLOCK_MENU_ICON_CLASS_NAME,
  BLOCK_MENU_ITEM_CLASS_NAME,
  LessonBlockToolbar,
} from "./LessonBlockToolbar";
import { LessonNoteCommentPopover, SelectionFloat } from "./LessonNoteCommentPopover";

import type { BlockMoveDirection, InsertableBlockType, SwitchableBlockType } from "./lessonBlocks";
import type { Editor } from "@tiptap/react";
import type { MouseEvent, PropsWithChildren } from "react";

// Block operations edit the same TipTap document as typing. The owner saves
// structural changes sooner. Only the AI notes remain prototype-only.
export const LESSON_BLOCK_INSERTER_TEST_ID = "lesson-block-inserter";

// How close (px) the pointer has to be to the middle of a gap for the line to show.
const GAP_HOVER_DISTANCE = 10;
// Space (px) between a block and its outline; the outline radius is field-sm (8) + this = 12.
const BLOCK_OUTLINE_OFFSET = 4;
// Space (px) at the block's sides: the outline sits wider than the text without moving it.
const BLOCK_OUTLINE_SIDE_OFFSET = 12;

// Edit mode: room around and between blocks so the line and its button sit in a gap, not on text.
const EDIT_MODE_CONTAINER_CLASS_NAME = [
  "relative py-mds-32",
  // Close to the reading spacing; the block's toolbar may overlap the end of the block above.
  "[&_.ProseMirror>*+*]:!mt-mds-24",
  "[&_.ProseMirror]:outline-none",
  "[&_.ProseMirror>:is(p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote)]:cursor-text",
].join(" ");

type BlockGap = {
  index: number;
  top: number;
};

type HoveredBlock = {
  index: number;
  top: number;
  left: number;
  width: number;
  height: number;
};

/** Selected lesson text and where its comment button goes (above the selection's first line). */
type TextSelectionAnchor = {
  from: number;
  to: number;
  top: number;
  left: number;
};

type LessonBlockInserterProps = PropsWithChildren<{
  enabled: boolean;
  editor: Editor | null;
  assetLibrary?: AssetLibraryConfig;
  onStructureChange?: () => void;
}>;

const getBlockElements = (container: HTMLElement): HTMLElement[] => {
  const blocksRoot = container.querySelector<HTMLElement>(".ProseMirror");
  if (!blocksRoot) return [];

  return Array.from(blocksRoot.children).filter(
    (element): element is HTMLElement =>
      element instanceof HTMLElement && !element.classList.contains("ProseMirror-gapcursor"),
  );
};

// Gaps where a block can be added: above the first block, between blocks and below the last one.
// The container is padded in edit mode, so the first and last gaps have room for the line.
const findBlockGaps = (container: HTMLElement): BlockGap[] => {
  const containerBox = container.getBoundingClientRect();
  const blocks = getBlockElements(container).map((block) => block.getBoundingClientRect());
  if (blocks.length === 0) return [];

  const gapEdges = [
    { above: containerBox.top, below: blocks[0].top },
    ...blocks.slice(1).map((nextBlock, blockIndex) => ({
      above: blocks[blockIndex].bottom,
      below: nextBlock.top,
    })),
    { above: blocks[blocks.length - 1].bottom, below: containerBox.bottom },
  ];

  return gapEdges.map(({ above, below }, gapIndex) => ({
    index: gapIndex,
    top: (above + below) / 2 - containerBox.top,
  }));
};

const measureBlock = (container: HTMLElement, blockIndex: number): HoveredBlock | null => {
  const block = getBlockElements(container)[blockIndex];
  if (!block) return null;

  const containerBox = container.getBoundingClientRect();
  const blockBox = block.getBoundingClientRect();
  return {
    index: blockIndex,
    top: blockBox.top - containerBox.top,
    left: blockBox.left - containerBox.left,
    width: blockBox.width,
    height: blockBox.height,
  };
};

const findBlockAtPointer = (container: HTMLElement, pointerY: number): HoveredBlock | null => {
  const blockIndex = getBlockElements(container).findIndex((block) => {
    const blockBox = block.getBoundingClientRect();
    return (
      pointerY >= blockBox.top - BLOCK_OUTLINE_OFFSET &&
      pointerY <= blockBox.bottom + BLOCK_OUTLINE_OFFSET
    );
  });

  return blockIndex === -1 ? null : measureBlock(container, blockIndex);
};

/** Where a comment button or popover goes for a piece of text: above its first line. */
const measureTextRange = (
  editor: Editor,
  container: HTMLElement,
  from: number,
  to: number,
): TextSelectionAnchor => {
  const containerBox = container.getBoundingClientRect();
  const start = editor.view.coordsAtPos(from);
  const end = editor.view.coordsAtPos(to);
  // On one line it is centred over the text; across lines, over the text's start.
  const isOneLine = Math.abs(start.top - end.top) < 1;
  const left = isOneLine ? (start.left + end.left) / 2 : start.left;

  return { from, to, top: start.top - containerBox.top, left: left - containerBox.left };
};

const isSameBlock = (current: HoveredBlock | null, next: HoveredBlock) =>
  current?.index === next.index &&
  current.top === next.top &&
  current.height === next.height &&
  current.width === next.width;

export function LessonBlockInserter({
  enabled,
  editor,
  children,
  assetLibrary,
  onStructureChange,
}: LessonBlockInserterProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  // The toolbar and the space between it and its block: the pointer may cross it to the toolbar.
  const toolbarAreaRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const [hoveredGap, setHoveredGap] = useState<BlockGap | null>(null);
  const [hoveredBlock, setHoveredBlock] = useState<HoveredBlock | null>(null);
  // While a menu is open the line or toolbar stays where it is, even when the pointer moves to it.
  const [media, setMedia] = useState<{
    index: number;
    types: readonly string[];
    replace?: boolean;
  } | null>(null);
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [isTypeMenuOpen, setIsTypeMenuOpen] = useState(false);
  const [textSelection, setTextSelection] = useState<TextSelectionAnchor | null>(null);
  // The text being commented on, while the comment popover is open.
  const [commentTarget, setCommentTarget] = useState<TextSelectionAnchor | null>(null);
  const isAnyMenuOpen = media !== null || isAddMenuOpen || isTypeMenuOpen || commentTarget !== null;

  useEffect(() => {
    if (!enabled || !editor || editor.isDestroyed) return;

    // First in line, so it sees Backspace and Delete before the editor's own key handling.
    editor.registerPlugin(createKeepBlocksPlugin(), (plugin, plugins) => [plugin, ...plugins]);
    if (lessonPrototypeEnabled)
      editor.registerPlugin(
        createLessonAiNotesPlugin({
          accept: t("studentLessonView.editMode.aiNotes.accept"),
          reject: t("studentLessonView.editMode.aiNotes.reject"),
          refine: {
            label: t("studentLessonView.editMode.aiNotes.refine"),
            placeholder: t("studentLessonView.editMode.aiNotes.refinePlaceholder"),
            onRefine: (noteId, request) => runLessonAiOnNote(editor, noteId, request),
          },
        }),
      );
    return () => {
      if (editor.isDestroyed) return;
      editor.unregisterPlugin(KEEP_BLOCKS_PLUGIN_KEY);
      if (lessonPrototypeEnabled) editor.unregisterPlugin(LESSON_AI_NOTES_PLUGIN_KEY);
    };
  }, [enabled, editor, t]);

  // Typing or pasting resizes and moves blocks: keep the outline and toolbar on the block, and drop
  // the add-block line, which would now sit in the wrong place.
  useEffect(() => {
    if (!enabled || !editor) return;

    let frame = 0;
    const handleUpdate = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const container = containerRef.current;
        if (!container) return;

        setHoveredGap(null);
        setHoveredBlock((current) => {
          if (!current) return current;
          const next = measureBlock(container, current.index);
          return next && isSameBlock(current, next) ? current : next;
        });
      });
    };

    editor.on("update", handleUpdate);
    return () => {
      cancelAnimationFrame(frame);
      editor.off("update", handleUpdate);
    };
  }, [enabled, editor]);

  // Selecting text shows a comment button above it, to tell AI what to change there.
  useEffect(() => {
    if (!lessonPrototypeEnabled || !enabled || !editor) return;

    const handleSelectionUpdate = () => {
      const container = containerRef.current;
      const { from, to, empty } = editor.state.selection;
      const selectedText = editor.state.doc.textBetween(from, to, " ").trim();
      if (!container || empty || !selectedText) {
        setTextSelection(null);
        return;
      }
      setTextSelection(measureTextRange(editor, container, from, to));
    };
    const handleBlur = () => setTextSelection(null);

    editor.on("selectionUpdate", handleSelectionUpdate);
    editor.on("blur", handleBlur);
    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate);
      editor.off("blur", handleBlur);
    };
  }, [enabled, editor]);

  const handleMouseMove = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      const container = containerRef.current;
      if (!container || isAnyMenuOpen) return;

      // Moving onto the toolbar keeps the block it belongs to.
      if (event.target instanceof Node && toolbarAreaRef.current?.contains(event.target)) return;
      if (event.target instanceof Node && addButtonRef.current?.contains(event.target)) return;

      const blockAtPointer = findBlockAtPointer(container, event.clientY);
      if (blockAtPointer) {
        setHoveredGap(null);
        setHoveredBlock((current) =>
          isSameBlock(current, blockAtPointer) ? current : blockAtPointer,
        );
        return;
      }

      setHoveredBlock(null);
      const pointerTop = event.clientY - container.getBoundingClientRect().top;
      const closestGap = findBlockGaps(container).find(
        (gap) => Math.abs(gap.top - pointerTop) <= GAP_HOVER_DISTANCE,
      );

      setHoveredGap((currentGap) => {
        if (!closestGap) return null;
        if (currentGap?.index === closestGap.index && currentGap.top === closestGap.top) {
          return currentGap;
        }
        return closestGap;
      });
    },
    [isAnyMenuOpen],
  );

  // After a change the block may have moved or changed size: follow it to its new place.
  const followBlock = (blockIndex: number) => {
    requestAnimationFrame(() => {
      const container = containerRef.current;
      setHoveredBlock(container ? measureBlock(container, blockIndex) : null);
    });
  };

  const handleAddMenuOpenChange = (open: boolean) => {
    setIsAddMenuOpen(open);
    if (!open) setHoveredGap(null);
  };

  const handleAddBlock = (blockType: InsertableBlockType) => {
    if (!editor || !hoveredGap) return;
    if (blockType === "image" || blockType === "video" || blockType === "assetLibrary") {
      const types = {
        image: ALLOWED_LESSON_IMAGE_FILE_TYPES,
        video: ALLOWED_VIDEO_FILE_TYPES,
        assetLibrary: RICH_TEXT_LESSON_ACCEPTED_FILE_TYPES,
      };
      setMedia({ index: hoveredGap.index, types: types[blockType] });
      setHoveredGap(null);
      return;
    }
    insertBlockAt(editor, hoveredGap.index, blockType);
    onStructureChange?.();
    setHoveredGap(null);
  };

  const handleTypeChange = (blockType: SwitchableBlockType) => {
    if (!editor || !hoveredBlock) return;
    setBlockType(editor, hoveredBlock.index, blockType);
    onStructureChange?.();
    followBlock(hoveredBlock.index);
  };

  const handleMove = (direction: BlockMoveDirection) => {
    if (!editor || !hoveredBlock) return;
    followBlock(moveBlock(editor, hoveredBlock.index, direction));
    onStructureChange?.();
  };

  const handleDelete = () => {
    if (!editor || !hoveredBlock) return;
    deleteBlock(editor, hoveredBlock.index);
    onStructureChange?.();
    setHoveredBlock(null);
  };

  const closeComment = useCallback(() => {
    setCommentTarget(null);
    setTextSelection(null);
    setHoveredBlock(null);
  }, []);

  // The block toolbar's AI button: a comment on all the block's text.
  const commentOnBlock = (blockIndex: number) => {
    const container = containerRef.current;
    if (!editor || !container) return;
    const textRange = selectBlockText(editor, blockIndex);
    if (!textRange) return;
    setCommentTarget(measureTextRange(editor, container, textRange.from, textRange.to));
  };

  const hoveredNode = editor && hoveredBlock ? getBlockNode(editor, hoveredBlock.index) : null;
  const hoveredBlockType = hoveredNode ? getSwitchableBlockType(hoveredNode) : null;
  const blockCount = editor?.state.doc.childCount ?? 0;

  return (
    <div
      ref={containerRef}
      data-testid={RICH_TEXT_HANDLES.CONTENT}
      className={EDIT_MODE_CONTAINER_CLASS_NAME}
      onMouseMove={enabled ? handleMouseMove : undefined}
      onMouseLeave={() => {
        if (isAnyMenuOpen) return;
        setHoveredGap(null);
        setHoveredBlock(null);
      }}
    >
      {children}
      {/* While text is selected, its AI button takes over from the block's toolbar. */}
      {enabled && hoveredBlock && !textSelection && (
        <>
          {/* Only text blocks get an outline; images and videos have their own frame. */}
          {hoveredBlockType && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute z-10 rounded-mds-field-sm border border-dashed border-primary-300"
              style={{
                top: hoveredBlock.top - BLOCK_OUTLINE_OFFSET,
                left: hoveredBlock.left - BLOCK_OUTLINE_SIDE_OFFSET,
                width: hoveredBlock.width + BLOCK_OUTLINE_SIDE_OFFSET * 2,
                height: hoveredBlock.height + BLOCK_OUTLINE_OFFSET * 2,
              }}
            />
          )}
          {/* The toolbar sits above the outline, at its right end, so it never covers the block's
              text. Its padding bridges the gap down to the block for the pointer. */}
          <div
            ref={toolbarAreaRef}
            className="absolute z-20 -translate-x-full -translate-y-full"
            style={{
              top: hoveredBlock.top,
              left: hoveredBlock.left + hoveredBlock.width + BLOCK_OUTLINE_SIDE_OFFSET,
              paddingBottom: BLOCK_OUTLINE_OFFSET,
            }}
          >
            <LessonBlockToolbar
              blockType={hoveredBlockType}
              canMoveUp={hoveredBlock.index > 0}
              canMoveDown={hoveredBlock.index < blockCount - 1}
              onTypeChange={handleTypeChange}
              onMove={handleMove}
              onDelete={handleDelete}
              onEditMedia={
                assetLibrary && hoveredNode?.isAtom && hoveredNode.attrs.src
                  ? () => {
                      setMedia({
                        index: hoveredBlock.index,
                        types: RICH_TEXT_LESSON_ACCEPTED_FILE_TYPES,
                        replace: true,
                      });
                      setHoveredBlock(null);
                    }
                  : undefined
              }
              onAiClick={() => commentOnBlock(hoveredBlock.index)}
              onTypeMenuOpenChange={setIsTypeMenuOpen}
            />
          </div>
        </>
      )}
      {enabled &&
        lessonPrototypeEnabled &&
        textSelection &&
        !commentTarget &&
        containerRef.current && (
          <SelectionFloat
            top={textSelection.top}
            left={textSelection.left}
            containerWidth={containerRef.current.clientWidth}
          >
            <button
              type="button"
              data-testid={LESSON_PROTOTYPE_HANDLES.SELECTION_COMMENT}
              // Keeps the editor's focus, so the selection stays highlighted.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setCommentTarget(textSelection)}
              className="flex items-center gap-mds-8 whitespace-nowrap rounded-full border border-mds-border bg-mds-bg-surface px-mds-12 py-mds-4 text-mds-button-sm font-semibold text-primary-700 shadow-lg transition-colors hover:bg-primary-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
            >
              <MessageSquarePlus aria-hidden="true" className="size-4 shrink-0" />
              {t("studentLessonView.editMode.aiNotes.comment")}
            </button>
          </SelectionFloat>
        )}
      {enabled && lessonPrototypeEnabled && commentTarget && containerRef.current && (
        <LessonNoteCommentPopover
          top={commentTarget.top}
          left={commentTarget.left}
          containerWidth={containerRef.current.clientWidth}
          onClose={closeComment}
          onSubmit={(comment) => {
            // AI starts on the comment right away; there is nothing more to send.
            if (editor)
              runLessonAiOnNote(editor, addLessonAiNote(editor, { ...commentTarget, comment }).id);
            closeComment();
          }}
        />
      )}
      {enabled && media && assetLibrary && editor && (
        <AssetLibraryDialog
          open
          editor={editor}
          config={assetLibrary}
          acceptedFileTypes={media.types}
          onOpenChange={(open) => {
            if (!open) setMedia(null);
          }}
          getInsertionRange={() => mediaInsertionRange(editor, media.index, Boolean(media.replace))}
        />
      )}
      {enabled && hoveredGap && (
        <div
          data-testid={LESSON_BLOCK_INSERTER_TEST_ID}
          className="pointer-events-none absolute inset-x-0 z-10 flex h-0 items-center justify-center"
          style={{ top: hoveredGap.top }}
        >
          <span
            aria-hidden="true"
            className="absolute inset-x-0 border-t border-dashed border-primary-300"
          />
          <DropdownMenu open={isAddMenuOpen} onOpenChange={handleAddMenuOpenChange}>
            <DropdownMenuTrigger asChild>
              <button
                ref={addButtonRef}
                type="button"
                data-testid={LEARNING_HANDLES.INLINE_ADD_BLOCK}
                className="group pointer-events-auto relative flex h-7 min-w-7 items-center justify-center gap-mds-4 rounded-full border border-brand bg-background px-mds-8 text-brand shadow-lg transition-all hover:px-mds-12 focus-visible:px-mds-12 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] data-[state=open]:px-mds-12"
                aria-label={t("studentLessonView.editMode.addBlock")}
              >
                <Plus aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={3} />
                <span className="hidden whitespace-nowrap text-[0.75rem] font-semibold group-hover:inline group-focus-visible:inline group-data-[state=open]:inline">
                  {t("studentLessonView.editMode.addBlock")}
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              data-testid={LEARNING_HANDLES.INLINE_BLOCK_MENU}
              align="center"
              sideOffset={8}
              collisionPadding={8}
              className="grid max-h-[var(--radix-dropdown-menu-content-available-height)] w-[30rem] max-w-[calc(100vw-var(--mds-space-32))] grid-cols-1 overflow-y-auto sm:grid-cols-2 gap-mds-8 rounded-2xl border-mds-border bg-mds-bg-surface p-mds-8 shadow-xl"
            >
              {/* Left column: text and headings. Right column: lists, then media. */}
              <div className="flex flex-col gap-y-mds-4">
                {TEXT_BLOCK_TYPES.map(({ value, icon: BlockIcon, labelKey }) => (
                  <DropdownMenuItem
                    key={value}
                    data-testid={LEARNING_HANDLES.inlineBlockOption(value)}
                    className={BLOCK_MENU_ITEM_CLASS_NAME}
                    onSelect={() => handleAddBlock(value)}
                  >
                    <BlockIcon aria-hidden="true" className={BLOCK_MENU_ICON_CLASS_NAME} />
                    {t(labelKey)}
                  </DropdownMenuItem>
                ))}
              </div>
              <div className="flex flex-col gap-y-mds-4 border-l border-mds-border pl-mds-8">
                {LIST_BLOCK_TYPES.map(({ value, icon: BlockIcon, labelKey }) => (
                  <DropdownMenuItem
                    key={value}
                    data-testid={LEARNING_HANDLES.inlineBlockOption(value)}
                    className={BLOCK_MENU_ITEM_CLASS_NAME}
                    onSelect={() => handleAddBlock(value)}
                  >
                    <BlockIcon aria-hidden="true" className={BLOCK_MENU_ICON_CLASS_NAME} />
                    {t(labelKey)}
                  </DropdownMenuItem>
                ))}
                {assetLibrary && <DropdownMenuSeparator className="my-mds-4 bg-mds-border" />}
                {assetLibrary &&
                  MEDIA_BLOCK_TYPES.map(({ value, icon: BlockIcon, labelKey }) => (
                    <DropdownMenuItem
                      key={value}
                      data-testid={LEARNING_HANDLES.inlineBlockOption(value)}
                      className={BLOCK_MENU_ITEM_CLASS_NAME}
                      onSelect={() => handleAddBlock(value)}
                    >
                      <BlockIcon aria-hidden="true" className={BLOCK_MENU_ICON_CLASS_NAME} />
                      {t(labelKey)}
                    </DropdownMenuItem>
                  ))}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}
