import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { designSystemFieldClassName, designSystemFieldSmallClassName } from "~/components/ui/input";
import { cn } from "~/lib/utils";

// Mentingo design system button (specs/components/button.md): All Round Gothic 600, uppercase,
// letter-spacing .1em, line height 1.6, 12px corners. Applied to the variants the design system
// defines and to ghost buttons with text (default, sm, lg); icon and xs ghosts and link stay compact.
const designSystemTypography =
  "rounded-mds-button font-mds-display font-semibold uppercase leading-[1.6] tracking-[0.1em]";

const designSystemVariants: Array<
  | "default"
  | "primary"
  | "secondary"
  | "outline"
  | "outline-inverse"
  | "destructive"
  | "destructive-outline"
> = [
  "default",
  "primary",
  "secondary",
  "outline",
  "outline-inverse",
  "destructive",
  "destructive-outline",
];

// All Round Gothic caps sit ~1.5px above the centre of their line box, so an icon next to them
// looks low. Text sizes lift direct child icons by 1px; the icon size (no text) stays centred.
const designSystemIconOffset = "[&>svg]:-translate-y-px";

// Variants that take the design system heights, padding and 12px text.
const designSystemSizeVariants: Array<(typeof designSystemVariants)[number] | "ghost"> = [
  ...designSystemVariants,
  "ghost",
];

const buttonVariantStyles = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-full text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        // Brand-coloured variants follow the tenant's colour (--brand / --contrast), not --mds-color-action.
        default: cn(designSystemTypography, "bg-brand text-contrast hover:opacity-90"),
        primary: cn(designSystemTypography, "bg-brand text-contrast hover:opacity-90"),
        destructive: cn(
          designSystemTypography,
          "bg-destructive text-primary-foreground hover:opacity-90",
        ),
        // Quieter destructive action next to other content, e.g. Archive in course settings.
        "destructive-outline": cn(
          designSystemTypography,
          "border border-error-300 bg-background text-error-700 hover:border-error-500 hover:bg-error-50",
        ),
        // Outline for dark backgrounds such as the course hero image.
        "outline-inverse": cn(
          designSystemTypography,
          "border border-mds-text-inverse bg-mds-bg-inverse text-mds-text-inverse backdrop-blur-mds-pill hover:bg-mds-inverse-hover",
        ),
        outline: cn(
          designSystemTypography,
          "border border-brand bg-background text-brand hover:opacity-80",
        ),
        secondary: cn(
          designSystemTypography,
          "border border-mds-border-quiet bg-background text-mds-text-muted hover:border-mds-text-secondary hover:text-mds-text-secondary",
        ),
        // Looks like a text field: date pickers and other popover triggers that hold a value.
        field: cn(
          designSystemFieldClassName,
          "justify-start gap-mds-8 text-left font-mds-text font-normal",
        ),
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 px-3",
        lg: "h-11 px-8",
        icon: "size-10",
        xs: "h-6 p-1 text-xs",
      },
    },
    compoundVariants: [
      {
        // Field padding and height win over the button sizes.
        variant: "field",
        size: ["default", "lg"],
        class: "h-auto px-mds-24 py-mds-12",
      },
      {
        // Small field, e.g. date filters next to small selects in table toolbars.
        variant: "field",
        size: "sm",
        class: designSystemFieldSmallClassName,
      },
      {
        // Ghost with text: no fill at rest, a quiet gray fill only on hover.
        variant: "ghost",
        size: ["default", "sm", "lg"],
        class: cn(
          designSystemTypography,
          "text-mds-text-secondary hover:bg-mds-bg-subtle hover:text-mds-text",
        ),
      },
      {
        variant: designSystemSizeVariants,
        size: "default",
        class: cn(
          "h-[var(--mds-button-height-small)] px-5 py-0 text-[length:var(--mds-text-button-size)]",
          designSystemIconOffset,
        ),
      },
      {
        variant: designSystemSizeVariants,
        size: "lg",
        class: cn(
          "h-[var(--mds-button-height-big)] px-[var(--mds-space-32)] text-[length:var(--mds-text-button-lg-size)]",
          designSystemIconOffset,
        ),
      },
      {
        // Compact size for dense screens and tables.
        variant: designSystemSizeVariants,
        size: "sm",
        class: cn(
          "h-[var(--mds-button-height-compact)] px-5 text-[length:var(--mds-text-button-size)]",
          designSystemIconOffset,
        ),
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

// Merged with tailwind-merge so compound and caller classes replace the base size classes,
// also where buttonVariants is used directly as a className (alert dialog, calendar).
const buttonVariants = (props?: Parameters<typeof buttonVariantStyles>[0]) =>
  cn(buttonVariantStyles(props));

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariantStyles> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={buttonVariants({ variant, size, className })} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
