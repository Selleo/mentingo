// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck - react-day-picker untyped library
import { format, getDate } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createContext, useContext } from "react";
import { DayContent, DayPicker } from "react-day-picker";
import { match } from "ts-pattern";

import { Checkmark } from "~/assets/svgs";
import { buttonVariants } from "~/components/ui/button";
import { cn } from "~/lib/utils";

import type { ComponentProps } from "react";
import type { DayContentProps, DayProps } from "react-day-picker";

export type CalendarProps = ComponentProps<typeof DayPicker> & {
  dates?: string[] | undefined;
  variant?: "default" | "streak";
  /** Adds a `data-testid` to each day of the default variant. */
  getDayTestId?: (date: Date) => string;
};

const DayTestIdContext = createContext<((date: Date) => string) | undefined>(undefined);

// Module-level component, so DayPicker keeps the same day cells across renders.
function TestIdDayContent(props: DayContentProps) {
  const getDayTestId = useContext(DayTestIdContext);

  return (
    <span data-testid={getDayTestId?.(props.date)}>
      <DayContent {...props} />
    </span>
  );
}

type CustomDayContentProps = DayProps & {
  "data-day": string;
  dates: string[] | undefined;
  day: { outside: boolean | undefined };
  children: { props: { children: string } };
};
function CustomDayContent({ dates, ...props }: CustomDayContentProps) {
  const formattedDate = format(props.date, "yyyy-MM-dd");
  const day = getDate(props.date);
  if (dates?.includes(formattedDate)) {
    const classes = cn(
      "text-primary-foreground hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground p-0 border aspect-square size-8 text-sm flex items-center justify-center has-[button]:hover:!bg-success-200 rounded-full has-[button]:hover:aria-selected:!bg-success-500 has-[button]:hover:text-accent-foreground has-[button]:hover:aria-selected:text-primary-foreground",
      { "bg-success-200 border-success-200": !!props?.activeModifiers?.outside },
      { "bg-success-500 border-success-500": !props?.activeModifiers?.outside },
    );
    return (
      <td className={classes}>
        <Checkmark className="size-6 text-white" />
      </td>
    );
  }
  const classes2 = cn(
    "p-0 border border-neutral-300 text-neutral-950 aspect-square size-8 text-sm flex items-center justify-center has-[button]:hover:!bg-success-200 rounded-full has-[button]:hover:aria-selected:!bg-success-500 has-[button]:hover:text-accent-foreground has-[button]:hover:aria-selected:text-primary-foreground",
    { "bg-neutral-100": !!props?.activeModifiers?.outside },
  );
  return <td className={classes2}>{day}</td>;
}
function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  dates,
  variant = "streak",
  getDayTestId,
  ...props
}: CalendarProps) {
  const baseClassNames = match(variant)
    .with("streak", () => ({
      table: "flex flex-col items-center",
      cell: "p-0",
      head_row: "flex justify-center w-full pt-3 pb-2 flex-row gap-1.5 lg:gap-2",
      head_cell: "w-8 text-center details-md text-neutral-950",
      row: "flex justify-center flex-row gap-1.5 lg:gap-2",
      tbody: "flex flex-col relative gap-1.5 lg:gap-3",
      months: "flex flex-col relative",
      month_caption:
        "flex justify-center h-10 w-full border-primary-500 border-b relative items-center",
      weekdays: "flex justify-center flex-row gap-1.5 lg:gap-2",
      weekday: "text-muted-foreground w-8 font-normal text-[0.8rem]",
      month:
        "gap-y-4 overflow-x-hidden w-full border border-primary-500 rounded-2xl pt-1.5 pb-4 lg:pb-6 px-2.5 lg:px-6",
      caption: "border-primary-500 border-b h-10 flex justify-center pt-1 relative items-center",
      caption_label: "truncate body-lg-md",
      button_next: cn(
        buttonVariants({
          variant: "outline",
          className: "absolute right-0 size-7 bg-transparent p-0 opacity-50 hover:opacity-100",
        }),
      ),
      button_previous: cn(
        buttonVariants({
          variant: "outline",
          className: "absolute left-0 size-7 bg-transparent p-0 opacity-50 hover:opacity-100",
        }),
      ),
      nav: "flex items-start justify-between absolute w-full",
      month_grid: "mt-4 w-full",
      week: "flex w-full mt-3 justify-center gap-1.5 lg:gap-2",
      day: "p-0 border border-neutral-300 text-neutral-950 aspect-square size-8 text-sm flex items-center justify-center has-[button]:hover:!bg-success-200 rounded-full has-[button]:hover:aria-selected:!bg-success-500 has-[button]:hover:text-accent-foreground has-[button]:hover:aria-selected:text-primary-foreground",
      day_button: cn(
        buttonVariants({ variant: "ghost", size: "icon" }),
        "size-8 p-0 font-normal transition-none hover:bg-transparent hover:text-inherit aria-selected:opacity-100",
      ),
      range_start: "day-range-start rounded-s-md",
      range_end: "day-range-end rounded-e-md",
      selected:
        "bg-success-500 border-success-500 text-primary-foreground hover:!bg-success-200 hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
      today: "bg-accent text-accent-foreground",
      outside:
        "day-outside border-success-200 text-white bg-success-200 aria-selected:bg-accent/50 aria-selected:text-muted-foreground aria-selected:opacity-30",
      disabled: "text-muted-foreground opacity-50",
      range_middle:
        "aria-selected:bg-accent hover:aria-selected:!bg-accent rounded-none aria-selected:text-accent-foreground hover:aria-selected:text-accent-foreground",
      hidden: "invisible",
    }))
    .otherwise(() => ({
      months: "flex flex-col sm:flex-row gap-4",
      // No frame of its own: the calendar sits in a popover or a card that already has one.
      month: "space-y-4",
      caption_dropdowns:
        "order-2 flex items-center justify-center gap-mds-8 [&_label]:sr-only [&_span]:sr-only",
      dropdown:
        "h-9 cursor-pointer appearance-none rounded-mds-field border border-mds-border-strong bg-mds-bg-field bg-mds-select-chevron bg-[length:16px] bg-[position:right_10px_center] bg-no-repeat pl-mds-12 pr-mds-32 text-sm font-semibold text-mds-text transition-colors hover:border-mds-text-body focus:border-mds-focus-ring focus:outline-none focus:ring-1 focus:ring-mds-focus-ring",
      dropdown_month: "order-2 w-auto",
      dropdown_year: "order-1 w-auto",
      dropdown_icon: "hidden",
      caption: "relative flex items-center justify-center gap-mds-8 pt-1",
      caption_label: "sr-only",
      vhidden: "sr-only",
      nav: "contents",
      nav_button: cn(
        buttonVariants({ variant: "ghost", size: "icon" }),
        "size-8 rounded-full text-mds-text-secondary hover:bg-mds-bg-subtle hover:text-mds-text",
      ),
      nav_button_previous: "order-1",
      nav_button_next: "order-3",
      table: "w-full border-collapse",
      head_row: "flex",
      head_row: "flex pb-mds-8",
      head_cell:
        "flex-1 text-center font-mds-display text-xs font-semibold uppercase tracking-[var(--mds-text-label-tracking)] text-mds-text-muted",
      row: "flex w-full mt-1",
      cell: "relative flex flex-1 justify-center p-0 text-center text-sm",
      // Days are circles: hover, today and the selected day all keep the round shape.
      day: cn(
        buttonVariants({ variant: "ghost", size: "icon" }),
        "size-9 rounded-full p-0 font-normal text-mds-text hover:bg-mds-bg-subtle hover:text-mds-text aria-selected:opacity-100",
      ),
      day_selected:
        "bg-primary-700 !text-white hover:bg-primary-600 hover:!text-white focus:bg-primary-700 focus:!text-white",
      day_today: "bg-mds-bg-subtle text-mds-text",
      day_outside: "day-outside text-neutral-500 opacity-50",
      day_disabled: "text-neutral-300 opacity-50",
      day_range_middle: "aria-selected:bg-neutral-100 aria-selected:text-neutral-900 rounded-none",
      day_hidden: "invisible",
    }));

  const components = match(variant)
    .with("streak", () => ({
      DayContent: ({ ...props }) => {
        return <CustomDayContent dates={dates} {...props} />;
      },
      IconLeft: () => <div className="sr-only" />,
      IconRight: () => <div className="sr-only" />,
    }))
    .otherwise(() => ({
      IconLeft: () => <ChevronLeft className="size-4" strokeWidth={2.5} />,
      IconRight: () => <ChevronRight className="size-4" strokeWidth={2.5} />,
      ...(getDayTestId && { DayContent: TestIdDayContent }),
    }));

  return (
    <DayTestIdContext.Provider value={getDayTestId}>
      <DayPicker
        showOutsideDays={showOutsideDays}
        className={cn("w-min max-w-[320px] md:w-full", className)}
        classNames={{
          ...baseClassNames,
          ...classNames,
        }}
        components={components}
        {...props}
      />
    </DayTestIdContext.Provider>
  );
}
Calendar.displayName = "Calendar";
export { Calendar };
