import { parseCalendarFeedUrl } from "../utils/calendar-feed-url.utils";

import {
  ACCEPTED_FEED_URL_CASES,
  REJECTED_FEED_URL_CASES,
} from "./calendar-feed-url.utils.scenarios";

describe("parseCalendarFeedUrl", () => {
  it.each(ACCEPTED_FEED_URL_CASES)("accepts $kind", ({ rawFeedUrl, expectedFeedUrl }) => {
    expect(parseCalendarFeedUrl(rawFeedUrl)?.toString()).toBe(expectedFeedUrl);
  });

  it.each(REJECTED_FEED_URL_CASES)("rejects $kind", ({ rawFeedUrl }) => {
    expect(parseCalendarFeedUrl(rawFeedUrl)).toBeNull();
  });
});
