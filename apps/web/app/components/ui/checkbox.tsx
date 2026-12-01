import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";
import * as React from "react";

import { cn } from "~/lib/utils";

const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> & { isSquareCheck?: boolean }
>(({ className, isSquareCheck, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      // Mentingo design system checkbox (specs/components/checkbox.md): 20px square, control radius,
      // strong border, surface background. The checked fill follows the tenant colour (--brand).
      isSquareCheck
        ? "mb-1 flex size-mds-checkbox-size shrink-0 items-center justify-center rounded-mds-control border border-primary-700 bg-mds-bg-surface"
        : "peer flex size-mds-checkbox-size shrink-0 items-center justify-center rounded-mds-control border border-mds-border-strong bg-mds-bg-surface focus-visible:shadow-mds-focus-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-brand data-[state=checked]:bg-brand data-[state=checked]:text-contrast data-[state=indeterminate]:border-brand data-[state=indeterminate]:bg-brand data-[state=indeterminate]:text-contrast",
      className,
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator className={cn("flex items-center justify-center text-current")}>
      {props.checked === "indeterminate" && <Minus className="size-3.5" strokeWidth={2.5} />}

      {isSquareCheck && <div className="border-px size-[9px] bg-primary-700" />}

      {!isSquareCheck && props.checked !== "indeterminate" && (
        <Check className="size-3.5" strokeWidth={2.5} />
      )}
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));

Checkbox.displayName = CheckboxPrimitive.Root.displayName;

export { Checkbox };
