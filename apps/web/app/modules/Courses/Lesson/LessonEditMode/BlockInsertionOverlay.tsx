import { Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { cn } from "~/lib/utils";

import { LESSON_EDIT_MODE_HANDLES } from "../../../../../e2e/data/learning/handles";

import {
  getTopLevelBlockBoundary,
  getTopLevelBlockIndex,
  insertExternalVideoAt,
  insertHeadingAt,
} from "./blockInsertion.utils";
import { InsertVideoDialog } from "./InsertVideoDialog";
import { INSERTABLE_BLOCK_OPTIONS, INSERTABLE_BLOCK_TYPES } from "./lessonEditMode.constants";

import type { InsertableBlockType } from "./lessonEditMode.constants";
import type { Editor } from "@tiptap/react";

type BlockInsertionOverlayProps = {
  editor: Editor;
  onUploadVideo: (file: File, position: number) => void;
};

type InsertionTarget = {
  /** Document position where the new block goes. */
  position: number;
  /** Line offset from the top of the editor frame, in px. */
  top: number;
};

/**
 * Shows a line with a "+" in the gap above or below the hovered top-level block. The "+" opens a
 * menu that inserts a heading (H1–H4) or a video block at that gap.
 */
export function BlockInsertionOverlay({ editor, onUploadVideo }: BlockInsertionOverlayProps) {
  const { t } = useTranslation();
  const overlayRef = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<InsertionTarget | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [videoPosition, setVideoPosition] = useState<number | null>(null);

  const isPinned = isMenuOpen || videoPosition !== null;

  const updateTarget = useCallback(
    (clientY: number) => {
      const frame = overlayRef.current?.parentElement;
      if (!frame) return;

      const blocks = Array.from(editor.view.dom.children);
      const hoveredBlock = blocks.find((block) => {
        const rect = block.getBoundingClientRect();
        return clientY >= rect.top && clientY <= rect.bottom;
      });
      if (!hoveredBlock) return;

      const blockIndex = getTopLevelBlockIndex(editor, hoveredBlock);
      if (blockIndex === null) return;

      const blockRect = hoveredBlock.getBoundingClientRect();
      const frameTop = frame.getBoundingClientRect().top;
      const isUpperHalf = clientY < blockRect.top + blockRect.height / 2;
      const placement = isUpperHalf ? "before" : "after";
      const lineEdge = isUpperHalf ? blockRect.top : blockRect.bottom;

      setTarget({
        position: getTopLevelBlockBoundary(editor, blockIndex, placement),
        top: lineEdge - frameTop,
      });
    },
    [editor],
  );

  useEffect(() => {
    const frame = overlayRef.current?.parentElement;
    if (!frame) return;

    const handleMouseMove = (event: MouseEvent) => {
      if (isPinned) return;
      // Keep the current line while the pointer is on its "+" button.
      if (overlayRef.current?.contains(event.target as Node)) return;
      updateTarget(event.clientY);
    };
    const handleMouseLeave = () => {
      if (!isPinned) setTarget(null);
    };

    frame.addEventListener("mousemove", handleMouseMove);
    frame.addEventListener("mouseleave", handleMouseLeave);
    return () => {
      frame.removeEventListener("mousemove", handleMouseMove);
      frame.removeEventListener("mouseleave", handleMouseLeave);
    };
  }, [isPinned, updateTarget]);

  const handleInsert = (type: InsertableBlockType) => {
    setIsMenuOpen(false);
    if (!target) return;

    if (type === INSERTABLE_BLOCK_TYPES.VIDEO) {
      setVideoPosition(target.position);
      return;
    }

    const headingLevel = INSERTABLE_BLOCK_OPTIONS.find(
      (option) => option.type === type,
    )?.headingLevel;
    if (headingLevel) insertHeadingAt(editor, target.position, headingLevel);
    setTarget(null);
  };

  const closeVideoDialog = () => {
    setVideoPosition(null);
    setTarget(null);
  };

  return (
    <div ref={overlayRef} className="pointer-events-none absolute inset-0 z-10">
      {target && (
        <div
          data-testid={LESSON_EDIT_MODE_HANDLES.INSERTION_LINE}
          className="pointer-events-auto absolute -left-8 right-0 flex -translate-y-1/2 items-center"
          style={{ top: target.top }}
        >
          <Popover open={isMenuOpen} onOpenChange={setIsMenuOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                size="icon"
                aria-label={t("studentLessonView.editMode.insertBlock")}
                data-testid={LESSON_EDIT_MODE_HANDLES.INSERT_BLOCK_BUTTON}
                className="size-6 shrink-0 rounded-full p-0 shadow-sm"
                onMouseDown={(event) => event.preventDefault()}
              >
                <Plus className="size-4" aria-hidden />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-56 p-1">
              <ul className="flex flex-col">
                {INSERTABLE_BLOCK_OPTIONS.map(({ type, labelKey, Icon }) => (
                  <li key={type}>
                    <button
                      type="button"
                      data-testid={LESSON_EDIT_MODE_HANDLES.insertOption(type)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-neutral-900",
                        "hover:bg-neutral-100 focus-visible:bg-neutral-100 focus-visible:outline-none",
                      )}
                      onClick={() => handleInsert(type)}
                    >
                      <Icon className="size-4 text-neutral-600" aria-hidden />
                      {t(labelKey)}
                    </button>
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>
          <div className="ml-2 h-0.5 flex-1 rounded-full bg-primary-300" aria-hidden />
        </div>
      )}

      <div className="pointer-events-auto">
        <InsertVideoDialog
          open={videoPosition !== null}
          onOpenChange={(open) => !open && closeVideoDialog()}
          onUploadFile={(file) => {
            if (videoPosition !== null) onUploadVideo(file, videoPosition);
          }}
          onInsertLink={(url) => {
            if (videoPosition !== null) insertExternalVideoAt(editor, videoPosition, url);
          }}
        />
      </div>
    </div>
  );
}
