import { parsePublicHttpUrl } from "src/luma/course-authoring-link-preview.utils";

const WEBCAL_PROTOCOL_PATTERN = /^webcals?:\/\//i;

/** Accepts webcal:// and https:// feed links and returns them only when they target a public HTTPS host. */
export const parseCalendarFeedUrl = (rawFeedUrl: string): URL | null => {
  const httpsFeedUrl = rawFeedUrl.trim().replace(WEBCAL_PROTOCOL_PATTERN, "https://");
  const feedUrl = parsePublicHttpUrl(httpsFeedUrl);

  if (!feedUrl || feedUrl.protocol !== "https:") return null;

  return feedUrl;
};
