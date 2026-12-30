import { useTranslation } from "react-i18next";

import { Accordion } from "~/components/ui/accordion";
import { cn } from "~/lib/utils";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { ActivityLogFeedItem } from "./ActivityLogFeedItem";

import type { ActivityLogItem } from "../activityLogs.utils";

type ActivityLogFeedProps = {
  items: ActivityLogItem[];
  isRefreshing: boolean;
};

const groupByDay = (items: ActivityLogItem[], language: string) => {
  const days = new Map<string, ActivityLogItem[]>();

  items.forEach((item) => {
    const day = formatLocalizedDate(language, item.createdAt, "PPPP");
    days.set(day, [...(days.get(day) ?? []), item]);
  });

  return [...days.entries()];
};

/** Platform events newest first, split by day. */
export const ActivityLogFeed = ({ items, isRefreshing }: ActivityLogFeedProps) => {
  const { i18n } = useTranslation();

  return (
    <Accordion
      type="single"
      collapsible
      aria-busy={isRefreshing}
      className={cn("flex flex-col gap-mds-24 transition-opacity", { "opacity-60": isRefreshing })}
    >
      {groupByDay(items, i18n.language).map(([day, dayItems]) => (
        <section key={day}>
          <h2 className="border-b border-mds-border px-mds-8 pb-mds-8 font-mds-display text-sm font-semibold text-mds-text">
            {day}
          </h2>
          {dayItems.map((item) => (
            <ActivityLogFeedItem key={item.id} item={item} />
          ))}
        </section>
      ))}
    </Accordion>
  );
};
