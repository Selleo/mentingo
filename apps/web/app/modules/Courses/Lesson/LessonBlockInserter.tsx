import {
  FilePlus,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  ImageIcon,
  List,
  ListOrdered,
  Plus,
  Type,
  Video,
} from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";

import type { MouseEvent, PropsWithChildren } from "react";

// UI mock of the "add block" line in lesson edit mode: hovering the gap between two blocks of the
// lesson text, or above the first or below the last one, shows a dashed line with a "+ Add block"
// button that opens a menu of block types. Clicking text lets the editor change it in place. Picking
// a block does nothing yet and text changes are not saved; that is still to be built.

export const LESSON_BLOCK_INSERTER_TEST_ID = "lesson-block-inserter";

// How close (px) the pointer has to be to the middle of a gap for the line to show.
const GAP_HOVER_DISTANCE = 14;

const TEXT_BLOCK_TYPES = [
  { value: "paragraph", icon: Type, labelKey: "richTextEditor.toolbar.format.paragraph" },
  { value: "h1", icon: Heading1, labelKey: "richTextEditor.toolbar.format.h1" },
  { value: "h2", icon: Heading2, labelKey: "richTextEditor.toolbar.format.h2" },
  { value: "h3", icon: Heading3, labelKey: "richTextEditor.toolbar.format.h3" },
  { value: "h4", icon: Heading4, labelKey: "richTextEditor.toolbar.format.h4" },
] as const;

const LIST_BLOCK_TYPES = [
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

const MEDIA_BLOCK_TYPES = [
  { value: "image", icon: ImageIcon, labelKey: "studentLessonView.editMode.blockTypes.image" },
  { value: "video", icon: Video, labelKey: "studentLessonView.editMode.blockTypes.video" },
  {
    value: "assetLibrary",
    icon: FilePlus,
    labelKey: "studentLessonView.editMode.blockTypes.assetLibrary",
  },
] as const;

const BLOCK_TYPE_ITEM_CLASS_NAME =
  "group flex cursor-pointer items-center gap-mds-12 rounded-mds-field px-mds-12 py-mds-8 text-mds-body text-mds-text outline-none data-[highlighted]:bg-primary-100 data-[highlighted]:text-primary-700";

const BLOCK_TYPE_ICON_CLASS_NAME =
  "size-5 shrink-0 text-mds-text-muted group-data-[highlighted]:text-current";

// Edit mode: room around and between blocks so the line and its button sit in a gap, not on text,
// and a dashed outline on the text block under the pointer to show it can be clicked and edited.
// The outline's corner is the block's radius plus its offset: field-sm (8) + 4 = the input radius.
const EDIT_MODE_CONTAINER_CLASS_NAME = [
  "relative py-mds-32",
  "[&_.ProseMirror>*+*]:!mt-mds-32",
  "[&_.ProseMirror]:outline-none",
  "[&_.ProseMirror>:is(p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote)]:cursor-text",
  "[&_.ProseMirror>:is(p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote)]:rounded-mds-field-sm",
  "[&_.ProseMirror>:is(p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote):hover]:outline-dashed",
  "[&_.ProseMirror>:is(p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote):hover]:outline-1",
  "[&_.ProseMirror>:is(p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote):hover]:outline-offset-4",
  "[&_.ProseMirror>:is(p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote):hover]:outline-primary-300",
].join(" ");

type BlockGap = {
  index: number;
  top: number;
};

type LessonBlockInserterProps = PropsWithChildren<{
  enabled: boolean;
}>;

// Gaps where a block can be added: above the first block, between blocks and below the last one.
// The container is padded in edit mode, so the first and last gaps have room for the line.
const findBlockGaps = (container: HTMLElement): BlockGap[] => {
  const blocksRoot = container.querySelector<HTMLElement>(".ProseMirror");
  if (!blocksRoot) return [];

  const containerBox = container.getBoundingClientRect();
  const blocks = Array.from(blocksRoot.children).map((block) => block.getBoundingClientRect());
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

export function LessonBlockInserter({ enabled, children }: LessonBlockInserterProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredGap, setHoveredGap] = useState<BlockGap | null>(null);
  // While the menu is open the line stays where it is, even when the pointer moves to the menu.
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleMouseMove = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      const container = containerRef.current;
      if (!container || isMenuOpen) return;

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
    [isMenuOpen],
  );

  const handleMenuOpenChange = (open: boolean) => {
    setIsMenuOpen(open);
    if (!open) setHoveredGap(null);
  };

  if (!enabled) return <>{children}</>;

  return (
    <div
      ref={containerRef}
      className={EDIT_MODE_CONTAINER_CLASS_NAME}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        if (!isMenuOpen) setHoveredGap(null);
      }}
    >
      {children}
      {hoveredGap && (
        <div
          data-testid={LESSON_BLOCK_INSERTER_TEST_ID}
          className="pointer-events-none absolute inset-x-0 z-10 flex h-0 items-center justify-center"
          style={{ top: hoveredGap.top }}
        >
          <span
            aria-hidden="true"
            className="absolute inset-x-0 border-t border-dashed border-primary-300"
          />
          <DropdownMenu open={isMenuOpen} onOpenChange={handleMenuOpenChange}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="group pointer-events-auto relative flex h-9 min-w-9 items-center justify-center gap-mds-8 rounded-full border border-brand bg-background px-mds-8 text-brand shadow-lg transition-all hover:px-mds-16 focus-visible:px-mds-16 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] data-[state=open]:px-mds-16"
                aria-label={t("studentLessonView.editMode.addBlock")}
              >
                <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={3} />
                <span className="hidden whitespace-nowrap text-mds-button-sm font-semibold group-hover:inline group-focus-visible:inline group-data-[state=open]:inline">
                  {t("studentLessonView.editMode.addBlock")}
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="center"
              sideOffset={8}
              className="grid w-[30rem] grid-cols-2 gap-mds-8 rounded-2xl border-mds-border bg-mds-bg-surface p-mds-8 shadow-xl"
            >
              {/* Left column: text and headings. Right column: lists, then media. */}
              <div className="flex flex-col gap-y-mds-4">
                {TEXT_BLOCK_TYPES.map(({ value, icon: BlockIcon, labelKey }) => (
                  <DropdownMenuItem key={value} className={BLOCK_TYPE_ITEM_CLASS_NAME}>
                    <BlockIcon aria-hidden="true" className={BLOCK_TYPE_ICON_CLASS_NAME} />
                    {t(labelKey)}
                  </DropdownMenuItem>
                ))}
              </div>
              <div className="flex flex-col gap-y-mds-4 border-l border-mds-border pl-mds-8">
                {LIST_BLOCK_TYPES.map(({ value, icon: BlockIcon, labelKey }) => (
                  <DropdownMenuItem key={value} className={BLOCK_TYPE_ITEM_CLASS_NAME}>
                    <BlockIcon aria-hidden="true" className={BLOCK_TYPE_ICON_CLASS_NAME} />
                    {t(labelKey)}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator className="my-mds-4 bg-mds-border" />
                {MEDIA_BLOCK_TYPES.map(({ value, icon: BlockIcon, labelKey }) => (
                  <DropdownMenuItem key={value} className={BLOCK_TYPE_ITEM_CLASS_NAME}>
                    <BlockIcon aria-hidden="true" className={BLOCK_TYPE_ICON_CLASS_NAME} />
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
