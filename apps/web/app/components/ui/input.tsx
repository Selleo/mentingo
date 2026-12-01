import * as React from "react";

import { cn } from "~/lib/utils";

// Mentingo design system text field (specs/components/input.md): field background with a
// --mds-color-border border at rest, --mds-color-border-strong on hover, the focus ring border on focus
// and the error border when the field is invalid. Shared by Input, Textarea and SelectTrigger.
export const designSystemFieldClassName =
  "rounded-mds-field border border-mds-border bg-mds-bg-field px-mds-24 py-mds-12 text-[length:var(--mds-text-body-size)] leading-[1.6] text-mds-text placeholder:text-mds-text-placeholder transition-colors hover:border-mds-border-strong focus:border-mds-focus-ring focus:outline-none aria-[invalid=true]:border-mds-border-error disabled:cursor-not-allowed disabled:opacity-50";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          designSystemFieldClassName,
          "!mt-0 flex w-full accent-accent-foreground file:border-0 file:bg-transparent file:text-sm file:font-medium",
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
