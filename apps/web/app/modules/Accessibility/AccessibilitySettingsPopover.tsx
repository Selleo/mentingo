import { useId } from "react";

import { Popover, PopoverAnchor, PopoverContent } from "~/components/ui/popover";

import { ACCESSIBILITY_PANEL_HANDLES } from "../../../e2e/data/accessibility/handles";

import { AccessibilityPanel } from "./AccessibilityPanel";

import type { PopoverContentProps } from "@radix-ui/react-popover";
import type { RefObject } from "react";

type AccessibilitySettingsPopoverProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClosed: () => void;
  sideOffset: number;
  anchorRef: RefObject<HTMLElement>;
  side?: PopoverContentProps["side"];
  align?: PopoverContentProps["align"];
};

// Opened from the avatar menu, so it anchors to the avatar instead of owning a trigger.
export function AccessibilitySettingsPopover({
  open,
  onOpenChange,
  onClosed,
  sideOffset,
  anchorRef,
  side = "right",
  align = "end",
}: AccessibilitySettingsPopoverProps) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <Popover modal open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor virtualRef={anchorRef} />
      <PopoverContent
        side={side}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={16}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        data-testid={ACCESSIBILITY_PANEL_HANDLES.PANEL}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
        className="max-h-[var(--radix-popover-content-available-height)] w-[22.5rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border-neutral-200 bg-white p-0 shadow-xl"
      >
        <AccessibilityPanel variant="popover" titleId={titleId} descriptionId={descriptionId} />
      </PopoverContent>
    </Popover>
  );
}
