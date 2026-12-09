import { CONTENT_MARKETPLACE_ERRORS } from "../content-marketplace.constants";

export const MARKETPLACE_AVAILABILITY_CASES = [
  {
    plugin: "has the marketplace enabled",
    reply: { status: 200, json: { capabilities: { contentMarketplace: { enabled: true } } } },
    enabled: true,
  },
  {
    plugin: "has the marketplace disabled",
    reply: { status: 200, json: { capabilities: { contentMarketplace: { enabled: false } } } },
    enabled: false,
  },
  {
    plugin: "fails",
    reply: { status: 500, json: { error: "internal" } },
    enabled: false,
  },
  {
    plugin: "answers without the marketplace capability",
    reply: { status: 200, json: { capabilities: {} } },
    enabled: false,
  },
] as const;

export const MARKETPLACE_UNAVAILABILITY = {
  NOT_CONNECTED: "is not connected",
  DISABLED: "has the marketplace disabled",
} as const;

export const MARKETPLACE_UNAVAILABLE_CASES = [
  { tenant: MARKETPLACE_UNAVAILABILITY.NOT_CONNECTED },
  { tenant: MARKETPLACE_UNAVAILABILITY.DISABLED },
] as const;

export const TENANT_COPY_STATES = {
  NOT_COPIED: "not copied",
  COPIED_AT_CURRENT_VERSION: "copied at its current version",
  COPIED_AT_OLDER_VERSION: "copied at an older version",
  ONLY_DUPLICATED: "only present as a duplicate of a copy",
} as const;

export const COPIED_COURSE_CASES = [
  { state: TENANT_COPY_STATES.NOT_COPIED, isCopied: false, isOutdated: false },
  { state: TENANT_COPY_STATES.COPIED_AT_CURRENT_VERSION, isCopied: true, isOutdated: false },
  { state: TENANT_COPY_STATES.COPIED_AT_OLDER_VERSION, isCopied: true, isOutdated: true },
  { state: TENANT_COPY_STATES.ONLY_DUPLICATED, isCopied: false, isOutdated: false },
] as const;

export const LISTING_READS = {
  DETAILS: "details",
  OUTLINE: "outline",
  THUMBNAIL: "thumbnail",
} as const;

export const PLUGIN_ERROR_CASES = [
  {
    read: LISTING_READS.DETAILS,
    pluginStatus: 404,
    status: 404,
    message: CONTENT_MARKETPLACE_ERRORS.LISTING_NOT_FOUND,
  },
  {
    read: LISTING_READS.OUTLINE,
    pluginStatus: 404,
    status: 404,
    message: CONTENT_MARKETPLACE_ERRORS.OUTLINE_NOT_FOUND,
  },
  {
    read: LISTING_READS.THUMBNAIL,
    pluginStatus: 404,
    status: 404,
    message: CONTENT_MARKETPLACE_ERRORS.THUMBNAIL_NOT_FOUND,
  },
  {
    read: LISTING_READS.DETAILS,
    pluginStatus: 401,
    status: 403,
    message: CONTENT_MARKETPLACE_ERRORS.UNAVAILABLE,
  },
  {
    read: LISTING_READS.DETAILS,
    pluginStatus: 403,
    status: 403,
    message: CONTENT_MARKETPLACE_ERRORS.UNAVAILABLE,
  },
  {
    read: LISTING_READS.DETAILS,
    pluginStatus: 500,
    status: 502,
    message: CONTENT_MARKETPLACE_ERRORS.SERVICE_ERROR,
  },
  {
    read: LISTING_READS.OUTLINE,
    pluginStatus: 503,
    status: 502,
    message: CONTENT_MARKETPLACE_ERRORS.SERVICE_ERROR,
  },
] as const;

export const LISTING_OUTLINE = {
  language: "pl",
  learningOutcomes: ["Rozpoznaje zagrożenia w miejscu pracy"],
  chapters: [
    {
      title: "Podstawy",
      lessons: [
        { title: "Dlaczego bezpieczeństwo", type: "content" },
        { title: "Sprawdź się", type: "quiz" },
      ],
    },
  ],
} as const;

export const CATALOG_CATEGORIES = ["Compliance", "Safety"] as const;

export const THUMBNAIL_CONTENT_TYPE = "image/png";
