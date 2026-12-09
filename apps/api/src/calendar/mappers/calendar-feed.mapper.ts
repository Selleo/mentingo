import {
  CALENDAR_SUBSCRIPTION_ERROR_CODES,
  CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS,
} from "@repo/shared";
import ICAL from "ical.js";
import { match } from "ts-pattern";

import {
  ICALENDAR_COMPONENTS,
  ICALENDAR_EVENT_STATUSES,
  ICALENDAR_FLOATING_TIMEZONE_ID,
  ICALENDAR_PARAMETERS,
  ICALENDAR_PRIVATE_CLASSIFICATIONS,
  ICALENDAR_PROPERTIES,
  ICALENDAR_RECURRENCE_FREQUENCY_SECONDS,
} from "../calendar.constants";
import { CalendarFeedError } from "../clients/calendar-feed.client";

import type {
  CalendarEventTimeRange,
  MappedSubscribedCalendarEvent,
} from "../types/calendar-subscription.types";

const MAX_FEED_EVENTS = 10_000;
const MAX_FEED_RECURRENCE_STEPS = 200_000;
const MAX_TITLE_LENGTH = 500;
const MAX_DESCRIPTION_LENGTH = 5_000;
const WEEK_SECONDS = 604_800;
const DAY_SECONDS = 86_400;
const PRIVATE_CLASSIFICATIONS = new Set<string>(Object.values(ICALENDAR_PRIVATE_CLASSIFICATIONS));
const DEFAULT_TIMEZONE = "UTC";
const PRIVATE_EVENT_FALLBACK_TITLE = "Private event";
const UNTITLED_EVENT_FALLBACK_TITLE = "Untitled event";

type FeedWindowBounds = { startUnixTime: number; endUnixTime: number };

type RecurrenceBudget = { remainingSteps: number };

type EventSeries = { uid: string; master: ICAL.Event | null; overrides: ICAL.Event[] };

/** Parses an iCalendar feed and expands its events into occurrences that overlap the sync window. */
export const mapCalendarFeedToEvents = (
  feedContent: string,
  syncWindow: CalendarEventTimeRange,
): MappedSubscribedCalendarEvent[] => {
  const calendar = parseCalendarComponent(feedContent);
  const registeredTimezoneIds = registerFeedTimezones(calendar);

  try {
    return mapCalendarEvents(calendar, {
      startUnixTime: Date.parse(syncWindow.start) / 1000,
      endUnixTime: Date.parse(syncWindow.end) / 1000,
    });
  } catch (error) {
    if (error instanceof CalendarFeedError) throw error;
    throw new CalendarFeedError(
      CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_INVALID,
      `Calendar feed events could not be expanded: ${error instanceof Error ? error.message : "unknown error"}`,
    );
  } finally {
    unregisterFeedTimezones(registeredTimezoneIds);
  }
};

const mapCalendarEvents = (calendar: ICAL.Component, windowBounds: FeedWindowBounds) => {
  const eventsById = new Map<string, MappedSubscribedCalendarEvent>();
  const recurrenceBudget: RecurrenceBudget = { remainingSteps: MAX_FEED_RECURRENCE_STEPS };

  for (const series of groupEventsIntoSeries(calendar)) {
    for (const mappedEvent of mapSeriesOccurrences(series, windowBounds, recurrenceBudget)) {
      eventsById.set(mappedEvent.externalEventId, mappedEvent);
      if (eventsById.size > MAX_FEED_EVENTS) throwFeedTooLarge();
    }
  }

  return [...eventsById.values()];
};

/** Refuses partial results: saving a truncated feed would delete every event that did not fit. */
const throwFeedTooLarge = (): never => {
  throw new CalendarFeedError(
    CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_TOO_LARGE,
    "Calendar feed has more events than can be synchronized",
  );
};

const parseCalendarComponent = (feedContent: string) => {
  try {
    return new ICAL.Component(ICAL.parse(feedContent));
  } catch {
    throw new CalendarFeedError(
      CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_INVALID,
      "Calendar feed is not valid iCalendar data",
    );
  }
};

/** Registers the feed's own timezone definitions without overriding zones that are already known. */
const registerFeedTimezones = (calendar: ICAL.Component) => {
  const registeredTimezoneIds: string[] = [];

  for (const timezoneComponent of calendar.getAllSubcomponents(ICALENDAR_COMPONENTS.TIMEZONE)) {
    const timezoneId = timezoneComponent.getFirstPropertyValue(ICALENDAR_PROPERTIES.TIMEZONE_ID);
    if (typeof timezoneId !== "string" || ICAL.TimezoneService.has(timezoneId)) continue;

    ICAL.TimezoneService.register(timezoneComponent);
    registeredTimezoneIds.push(timezoneId);
  }

  return registeredTimezoneIds;
};

const unregisterFeedTimezones = (timezoneIds: string[]) => {
  for (const timezoneId of timezoneIds) ICAL.TimezoneService.remove(timezoneId);
};

const groupEventsIntoSeries = (calendar: ICAL.Component): EventSeries[] => {
  const seriesByUid = new Map<string, EventSeries>();

  for (const vevent of calendar.getAllSubcomponents(ICALENDAR_COMPONENTS.EVENT)) {
    const event = new ICAL.Event(vevent);
    if (!event.uid) continue;

    const series = seriesByUid.get(event.uid) ?? { uid: event.uid, master: null, overrides: [] };
    if (event.isRecurrenceException()) series.overrides.push(event);
    else series.master = event;

    seriesByUid.set(event.uid, series);
  }

  return [...seriesByUid.values()];
};

/** Overrides replace their original slot and are placed where they now occur, even if moved into the window. */
const mapSeriesOccurrences = (
  series: EventSeries,
  windowBounds: FeedWindowBounds,
  recurrenceBudget: RecurrenceBudget,
) => {
  const overriddenStartTimes = new Set(
    series.overrides.map((override) => override.recurrenceId.toUnixTime()),
  );
  const overrideOccurrences = series.overrides.flatMap((override) =>
    mapOccurrenceInWindow(
      buildOccurrenceEventId(series.uid, override.recurrenceId),
      override,
      override.startDate,
      override.endDate,
      windowBounds,
    ),
  );

  if (!series.master) return overrideOccurrences;

  const master = series.master;
  const masterOccurrences = match(master.isRecurring())
    .with(true, () =>
      expandRecurringMaster(master, overriddenStartTimes, windowBounds, recurrenceBudget),
    )
    .with(false, () => mapNonRecurringMaster(master, overriddenStartTimes, windowBounds))
    .exhaustive();

  return [...masterOccurrences, ...overrideOccurrences];
};

const mapNonRecurringMaster = (
  master: ICAL.Event,
  overriddenStartTimes: Set<number>,
  windowBounds: FeedWindowBounds,
) => {
  if (overriddenStartTimes.has(master.startDate.toUnixTime())) return [];

  return mapOccurrenceInWindow(master.uid, master, master.startDate, master.endDate, windowBounds);
};

const expandRecurringMaster = (
  master: ICAL.Event,
  overriddenStartTimes: Set<number>,
  windowBounds: FeedWindowBounds,
  recurrenceBudget: RecurrenceBudget,
) => {
  const occurrences: MappedSubscribedCalendarEvent[] = [];
  const durationSeconds = master.endDate.toUnixTime() - master.startDate.toUnixTime();
  const expansion = master.iterator(getExpansionStart(master, durationSeconds, windowBounds));
  const fallbackTimezoneId = getUndefinedFeedTimezoneId(master);

  for (;;) {
    if (recurrenceBudget.remainingSteps <= 0 || occurrences.length > MAX_FEED_EVENTS) {
      throwFeedTooLarge();
    }
    recurrenceBudget.remainingSteps -= 1;

    const occurrenceStart = expansion.next();
    if (
      !occurrenceStart ||
      toUnixTime(occurrenceStart, fallbackTimezoneId) >= windowBounds.endUnixTime
    ) {
      break;
    }
    if (overriddenStartTimes.has(occurrenceStart.toUnixTime())) continue;

    const occurrenceEnd = occurrenceStart.clone();
    occurrenceEnd.addDuration(master.duration);

    occurrences.push(
      ...mapOccurrenceInWindow(
        buildOccurrenceEventId(master.uid, occurrenceStart),
        master,
        occurrenceStart,
        occurrenceEnd,
        windowBounds,
      ),
    );
  }

  return occurrences;
};

/**
 * Skips whole weeks of an open-ended rule so expansion starts just before the window. Week multiples
 * keep weekday and time-of-day patterns intact; rules with COUNT must start at DTSTART to count correctly.
 */
const getExpansionStart = (
  master: ICAL.Event,
  durationSeconds: number,
  windowBounds: FeedWindowBounds,
) => {
  const recurrenceRule = master.component.getFirstPropertyValue(
    ICALENDAR_PROPERTIES.RECURRENCE_RULE,
  );
  if (!(recurrenceRule instanceof ICAL.Recur) || recurrenceRule.count) return undefined;

  const frequencySeconds = ICALENDAR_RECURRENCE_FREQUENCY_SECONDS[recurrenceRule.freq];
  if (!frequencySeconds) return undefined;

  const alignmentSeconds = getLeastCommonMultiple(
    frequencySeconds * (recurrenceRule.interval || 1),
    WEEK_SECONDS,
  );
  const targetStartUnixTime = windowBounds.startUnixTime - durationSeconds - alignmentSeconds;
  const secondsToSkip = targetStartUnixTime - master.startDate.toUnixTime();
  if (secondsToSkip <= 0) return undefined;

  const daysToSkip =
    (Math.floor(secondsToSkip / alignmentSeconds) * alignmentSeconds) / DAY_SECONDS;
  const expansionStart = master.startDate.clone();
  expansionStart.adjust(daysToSkip, 0, 0, 0);

  return expansionStart;
};

const getLeastCommonMultiple = (first: number, second: number) =>
  (first / getGreatestCommonDivisor(first, second)) * second;

const getGreatestCommonDivisor = (first: number, second: number): number =>
  second === 0 ? first : getGreatestCommonDivisor(second, first % second);

const mapOccurrenceInWindow = (
  externalEventId: string,
  event: ICAL.Event,
  startDate: ICAL.Time,
  endDate: ICAL.Time,
  windowBounds: FeedWindowBounds,
) => {
  if (isEventCancelled(event)) return [];

  const fallbackTimezoneId = getUndefinedFeedTimezoneId(event);
  const startUnixTime = toUnixTime(startDate, fallbackTimezoneId);
  const endUnixTime = toUnixTime(endDate, fallbackTimezoneId);

  if (startUnixTime >= windowBounds.endUnixTime || endUnixTime <= windowBounds.startUnixTime) {
    return [];
  }

  return [
    {
      externalEventId,
      ...getEventContent(event),
      startsAt: new Date(startUnixTime * 1000).toISOString(),
      endsAt: new Date(endUnixTime * 1000).toISOString(),
      allDay: startDate.isDate,
      timezone: getTimezoneId(startDate, fallbackTimezoneId),
    },
  ];
};

/**
 * Private events expose no details. Private and untitled events carry a placeholder the web app
 * translates; the English title is only stored as a fallback.
 */
const getEventContent = (event: ICAL.Event) => {
  if (isEventPrivate(event)) {
    return {
      title: PRIVATE_EVENT_FALLBACK_TITLE,
      titlePlaceholder: CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS.PRIVATE,
      description: null,
      location: null,
      webLink: null,
    };
  }

  const titleDetails = match(truncateOptionalText(event.summary, MAX_TITLE_LENGTH))
    .with(null, () => ({
      title: UNTITLED_EVENT_FALLBACK_TITLE,
      titlePlaceholder: CALENDAR_SUBSCRIPTION_EVENT_TITLE_PLACEHOLDERS.UNTITLED,
    }))
    .otherwise((summary) => ({ title: summary, titlePlaceholder: null }));

  return {
    ...titleDetails,
    description: truncateOptionalText(event.description, MAX_DESCRIPTION_LENGTH),
    location: truncateOptionalText(event.location, MAX_TITLE_LENGTH),
    webLink: getWebLink(event),
  };
};

const buildOccurrenceEventId = (uid: string, recurrenceId: ICAL.Time) =>
  `${uid}::${recurrenceId.toString()}`;

const isEventCancelled = (event: ICAL.Event) =>
  String(event.component.getFirstPropertyValue(ICALENDAR_PROPERTIES.STATUS) ?? "").toUpperCase() ===
  ICALENDAR_EVENT_STATUSES.CANCELLED;

const isEventPrivate = (event: ICAL.Event) =>
  PRIVATE_CLASSIFICATIONS.has(
    String(
      event.component.getFirstPropertyValue(ICALENDAR_PROPERTIES.CLASSIFICATION) ?? "",
    ).toUpperCase(),
  );

/** Returns a TZID the feed references without defining it, when the runtime knows it as an IANA zone. */
const getUndefinedFeedTimezoneId = (event: ICAL.Event) => {
  const timezoneId = event.component
    .getFirstProperty(ICALENDAR_PROPERTIES.START)
    ?.getParameter(ICALENDAR_PARAMETERS.TIMEZONE_ID);

  if (typeof timezoneId !== "string" || ICAL.TimezoneService.has(timezoneId)) return null;
  return isKnownIanaTimezone(timezoneId) ? timezoneId : null;
};

const isKnownIanaTimezone = (timezoneId: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezoneId });
    return true;
  } catch {
    return false;
  }
};

const isFloatingTime = (time: ICAL.Time) =>
  !time.zone || time.zone.tzid === ICALENDAR_FLOATING_TIMEZONE_ID;

const toUnixTime = (time: ICAL.Time, fallbackTimezoneId: string | null) => {
  if (time.isDate) return Date.UTC(time.year, time.month - 1, time.day) / 1000;
  if (fallbackTimezoneId && isFloatingTime(time)) {
    return convertWallTimeToUnixTime(time, fallbackTimezoneId);
  }

  return time.toUnixTime();
};

const convertWallTimeToUnixTime = (time: ICAL.Time, timezoneId: string) => {
  const wallTimeAsUtcMs = Date.UTC(
    time.year,
    time.month - 1,
    time.day,
    time.hour,
    time.minute,
    time.second,
  );
  const firstGuessMs = wallTimeAsUtcMs - getTimezoneOffsetMs(wallTimeAsUtcMs, timezoneId);
  const correctedMs = wallTimeAsUtcMs - getTimezoneOffsetMs(firstGuessMs, timezoneId);

  return correctedMs / 1000;
};

const getTimezoneOffsetMs = (utcMs: number, timezoneId: string) => {
  const dateParts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezoneId,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(utcMs))
      .map((datePart) => [datePart.type, Number(datePart.value)]),
  );
  const zonedWallTimeMs = Date.UTC(
    dateParts.year,
    dateParts.month - 1,
    dateParts.day,
    dateParts.hour,
    dateParts.minute,
    dateParts.second,
  );

  return zonedWallTimeMs - Math.floor(utcMs / 1000) * 1000;
};

const getTimezoneId = (time: ICAL.Time, fallbackTimezoneId: string | null) => {
  if (time.isDate) return DEFAULT_TIMEZONE;
  if (isFloatingTime(time)) return fallbackTimezoneId ?? DEFAULT_TIMEZONE;
  return time.zone.tzid;
};

const getWebLink = (event: ICAL.Event) => {
  const url = event.component.getFirstPropertyValue(ICALENDAR_PROPERTIES.URL);
  if (typeof url !== "string") return null;

  try {
    const parsedUrl = new URL(url);
    return parsedUrl.protocol === "https:" ? parsedUrl.toString() : null;
  } catch {
    return null;
  }
};

const truncateOptionalText = (value: string | null | undefined, maxLength: number) => {
  const trimmedValue = value?.trim();
  if (!trimmedValue) return null;
  return trimmedValue.slice(0, maxLength);
};
