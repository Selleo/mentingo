import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

type DateTileProps = {
  date: string | Date;
  /** Brand-coloured, for a date that is close or missed. */
  isUrgent?: boolean;
  className?: string;
};

/** Square with the day over the short month name, for lists of dates. */
export function DateTile({ date, isUrgent = false, className }: DateTileProps) {
  const { i18n } = useTranslation();
  const value = new Date(date);

  return (
    <time
      dateTime={value.toISOString()}
      className={cn(
        "flex size-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-mds-card font-mds-display leading-none",
        { "bg-brand text-contrast": isUrgent, "bg-mds-bg-page text-mds-text": !isUrgent },
        className,
      )}
    >
      <span className="text-lg font-semibold leading-none">{value.getDate()}</span>
      <span className="text-[0.6875rem] uppercase leading-none tracking-[0.08em]">
        {new Intl.DateTimeFormat(i18n.language, { month: "short" }).format(value).replace(".", "")}
      </span>
    </time>
  );
}
