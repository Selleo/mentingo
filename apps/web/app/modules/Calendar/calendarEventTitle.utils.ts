import {
  CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS,
  type CalendarSubscriptionEventTitlePlaceholder,
} from "@repo/shared";
import { match } from "ts-pattern";

import type { TFunction } from "i18next";

/** Shared-calendar events can carry a placeholder instead of a title the API cannot translate. */
export const getCalendarEventDisplayTitle = (
  t: TFunction,
  title: string,
  titlePlaceholder: CalendarSubscriptionEventTitlePlaceholder | null | undefined,
) =>
  match(titlePlaceholder)
    .with(CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS.PRIVATE, () =>
      t("calendarSubscription.eventTitle.private"),
    )
    .with(CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS.UNTITLED, () =>
      t("calendarSubscription.eventTitle.untitled"),
    )
    .otherwise(() => title);
