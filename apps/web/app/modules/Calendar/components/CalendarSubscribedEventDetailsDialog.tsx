import { CalendarClock, CalendarRange, ExternalLink, MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "~/components/ui/dialog";

import { getCalendarEventDisplayTitle } from "../calendarEventTitle.utils";

import { formatEventDateRange } from "./calendarEventDetailsDialog.utils";
import { CalendarEventMetaRow } from "./CalendarEventMetaRow";

import type { SubscribedCalendarEventDetails } from "../calendarEventDetails.types";

type CalendarSubscribedEventDetailsDialogProps = {
  eventDetails: SubscribedCalendarEventDetails;
};

export function CalendarSubscribedEventDetailsDialog({
  eventDetails,
}: CalendarSubscribedEventDetailsDialogProps) {
  const { t } = useTranslation();
  const subscribedCalendar = eventDetails.payload.subscribedCalendar;

  return (
    <>
      <DialogHeader
        className="border-b border-mds-border px-6 py-5"
        style={{ borderTop: `4px solid ${subscribedCalendar.color}` }}
      >
        <div className="flex items-start gap-3 pr-7">
          <div
            className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg text-white"
            style={{ backgroundColor: subscribedCalendar.color }}
          >
            <CalendarRange className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <DialogTitle className="truncate text-xl">
              {getCalendarEventDisplayTitle(
                t,
                eventDetails.title,
                subscribedCalendar.titlePlaceholder,
              )}
            </DialogTitle>
            <DialogDescription className="mt-1">
              {subscribedCalendar.calendarName}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="grid max-h-[calc(88dvh-8rem)] gap-4 overflow-y-auto px-6 py-5">
        <div className="grid gap-3">
          <CalendarEventMetaRow
            icon={<CalendarClock className="size-4" />}
            label={t("calendarView.details.field.time")}
            value={
              <span className="grid gap-0.5">
                <span>
                  {formatEventDateRange(
                    eventDetails.startsAt,
                    eventDetails.endsAt,
                    eventDetails.allDay,
                  )}
                </span>
                <span className="text-xs text-neutral-500">{eventDetails.timezone}</span>
              </span>
            }
          />

          {eventDetails.location && (
            <CalendarEventMetaRow
              icon={<MapPin className="size-4" />}
              label={t("calendarView.details.field.location")}
              value={eventDetails.location}
            />
          )}
        </div>

        {eventDetails.description && (
          <p className="whitespace-pre-line break-words text-mds-body-sm text-mds-text-body">
            {eventDetails.description}
          </p>
        )}

        {subscribedCalendar.webLink && (
          <div className="border-t border-mds-border pt-4">
            <Button asChild variant="outline" className="w-full gap-2">
              <a href={subscribedCalendar.webLink} target="_blank" rel="noreferrer noopener">
                <ExternalLink className="size-4" />
                {t("calendarSubscription.details.openLink")}
              </a>
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
