import * as React from "react";

import { cn } from "~/lib/utils";

// Mentingo design system text field (specs/components/input.md): field background with a
// --mds-color-border border at rest, --mds-color-border-strong on hover, the focus ring border on focus
// and the error border when the field is invalid. Shared by Input, Textarea and SelectTrigger.
export const designSystemFieldClassName =
  "rounded-mds-field border border-mds-border-strong bg-mds-bg-field px-mds-24 py-mds-12 text-[length:var(--mds-text-body-size)] leading-[1.6] text-mds-text placeholder:text-mds-text-placeholder transition-colors hover:border-mds-text-body focus:border-mds-focus-ring focus:outline-none focus:ring-1 focus:ring-mds-focus-ring aria-[invalid=true]:border-mds-border-error disabled:cursor-not-allowed disabled:opacity-50";

// Small field for filter bars and dense toolbars: 40px high like the default button, 12px side
// padding, 14px text and 8px corners. Used by Input (fieldSize="sm"), SelectTrigger (size="sm"),
// the field button (size="sm") and OptionPicker.
export const designSystemFieldSmallClassName =
  "h-mds-button-height-small rounded-mds-field-sm px-mds-12 py-0 text-[length:var(--mds-text-body-sm-size)]";

export type FieldSize = "default" | "sm";

// Radios, checkboxes, colour pickers and sliders are not text fields: they keep the base they had
// before the design system field, and callers style them (size, appearance, checked colours).
const NON_TEXT_INPUT_TYPES = new Set(["radio", "checkbox", "color", "range"]);

const nonTextInputClassName =
  "body-base !mt-0 flex h-[42px] w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 accent-accent-foreground focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  fieldSize?: FieldSize;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, fieldSize = "default", ...props }, ref) => {
    const isTextInput = !type || !NON_TEXT_INPUT_TYPES.has(type);

    return (
      <input
        type={type}
        className={cn(
          isTextInput && designSystemFieldClassName,
          isTextInput && fieldSize === "sm" && designSystemFieldSmallClassName,
          isTextInput &&
            "!mt-0 flex w-full accent-accent-foreground file:border-0 file:bg-transparent file:text-sm file:font-medium",
          !isTextInput && nonTextInputClassName,
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);

Input.displayName = "Input";

export { Input };
