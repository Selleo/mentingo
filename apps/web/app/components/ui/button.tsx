import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "~/lib/utils";

// Mentingo design system button (specs/components/button.md): All Round Gothic 600, uppercase,
// letter-spacing .1em, line height 1.6, pill shape. Applied to the variants the design system
// defines; ghost and link stay compact for icon buttons, menus and calendar cells.
const designSystemTypography =
  "font-mds-display font-semibold uppercase leading-[1.6] tracking-[0.1em]";

const designSystemVariants: Array<"default" | "primary" | "secondary" | "outline" | "destructive"> =
  ["default", "primary", "secondary", "outline", "destructive"];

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
        outline: cn(
          designSystemTypography,
          "border border-brand bg-background text-brand hover:opacity-80",
        ),
        secondary: cn(
          designSystemTypography,
          "border border-mds-border-quiet bg-background text-mds-text-muted hover:border-mds-text-secondary hover:text-mds-text-secondary",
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
        variant: designSystemVariants,
        size: "default",
        class:
          "h-[var(--mds-button-height-small)] px-[var(--mds-space-32)] py-0 text-[length:var(--mds-text-button-sm-size)]",
      },
      {
        variant: designSystemVariants,
        size: "lg",
        class:
          "h-[var(--mds-button-height-big)] px-[var(--mds-space-32)] text-[length:var(--mds-text-button-size)]",
      },
      {
        // The design system has no compact size; dense screens keep a 36px height.
        variant: designSystemVariants,
        size: "sm",
        class: "px-[var(--mds-space-24)] text-[length:var(--mds-text-button-sm-size)]",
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
