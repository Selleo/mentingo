import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import https from "node:https";

import { Injectable } from "@nestjs/common";
import {
  CALENDAR_SUBSCRIPTION_ERROR_CODES,
  type CalendarSubscriptionErrorCode,
} from "@repo/shared";
import axios, { AxiosError } from "axios";
import { match } from "ts-pattern";

import { isBlockedAddress } from "src/luma/course-authoring-link-preview.utils";

import { parseCalendarFeedUrl } from "../utils/calendar-feed-url.utils";

import type { LookupFunction } from "node:net";

const FEED_REQUEST_TIMEOUT_MS = 15_000;
const FEED_MAX_BYTES = 10 * 1024 * 1024;
const FEED_MAX_REDIRECTS = 3;
const FEED_USER_AGENT = "MentingoCalendar/1.0";
const ACCESS_DENIED_STATUSES = new Set([401, 403]);

export class CalendarFeedError extends Error {
  constructor(
    readonly errorCode: CalendarSubscriptionErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const publicAddressLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);

    const resolvedAddresses = addresses as LookupAddress[];
    const resolvesToBlockedAddress =
      resolvedAddresses.length === 0 ||
      resolvedAddresses.some(({ address }) => isBlockedAddress(address));

    if (resolvesToBlockedAddress) {
      return callback(
        Object.assign(new Error("Blocked calendar feed address"), { code: "EBLOCKED" }),
        "",
        0,
      );
    }

    if (options.all) return callback(null, resolvedAddresses);
    return callback(null, resolvedAddresses[0].address, resolvedAddresses[0].family);
  });
};

@Injectable()
export class CalendarFeedClient {
  private readonly publicHttpsAgent = new https.Agent({ lookup: publicAddressLookup });

  /** Downloads an iCalendar feed from a public HTTPS host, re-validating every redirect target. */
  async downloadFeed(feedUrl: string): Promise<string> {
    const parsedFeedUrl = parseCalendarFeedUrl(feedUrl);
    if (!parsedFeedUrl) {
      throw new CalendarFeedError(
        CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_UNREACHABLE,
        "Calendar feed URL is not a public HTTPS address",
      );
    }

    try {
      const response = await axios.get<string>(parsedFeedUrl.toString(), {
        httpsAgent: this.publicHttpsAgent,
        proxy: false,
        timeout: FEED_REQUEST_TIMEOUT_MS,
        maxContentLength: FEED_MAX_BYTES,
        maxRedirects: FEED_MAX_REDIRECTS,
        beforeRedirect: (redirectOptions) => {
          if (!parseCalendarFeedUrl(String(redirectOptions.href))) {
            throw new Error("Calendar feed redirect target rejected");
          }
        },
        responseType: "text",
        transformResponse: (body) => body,
        headers: { accept: "text/calendar, text/plain;q=0.5", "user-agent": FEED_USER_AGENT },
      });

      return response.data;
    } catch (error) {
      throw this.toCalendarFeedError(error);
    }
  }

  private toCalendarFeedError(error: unknown) {
    const exceededMaxSize =
      error instanceof AxiosError && error.message.includes("maxContentLength");

    if (exceededMaxSize) {
      return new CalendarFeedError(
        CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_TOO_LARGE,
        "Calendar feed exceeds the size limit",
      );
    }

    const status = error instanceof AxiosError ? error.response?.status : undefined;
    const errorCode = match(status)
      .when(
        (responseStatus) =>
          responseStatus !== undefined && ACCESS_DENIED_STATUSES.has(responseStatus),
        () => CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_ACCESS_DENIED,
      )
      .otherwise(() => CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_UNREACHABLE);

    return new CalendarFeedError(
      errorCode,
      `Calendar feed download failed${status ? ` with status ${status}` : ""}`,
    );
  }
}
