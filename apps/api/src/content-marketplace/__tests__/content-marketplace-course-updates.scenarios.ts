export const LISTING_STATES = {
  SAME_VERSION: "same version",
  NEWER_VERSION: "newer version",
  REMOVED: "removed",
} as const;

export const ANNOUNCED_VERSIONS = {
  NONE: "none",
  LISTING_VERSION: "listing version",
  EARLIER_UPDATE: "earlier update",
} as const;

export const UPDATE_CHECK_CASES = [
  {
    situation: "the listing published a newer version",
    listing: LISTING_STATES.NEWER_VERSION,
    announced: ANNOUNCED_VERSIONS.NONE,
    isArchived: false,
    isAnnounced: true,
  },
  {
    situation: "the course is on the listing's current version",
    listing: LISTING_STATES.SAME_VERSION,
    announced: ANNOUNCED_VERSIONS.NONE,
    isArchived: false,
    isAnnounced: false,
  },
  {
    situation: "admins were already told about the newer version",
    listing: LISTING_STATES.NEWER_VERSION,
    announced: ANNOUNCED_VERSIONS.LISTING_VERSION,
    isArchived: false,
    isAnnounced: false,
  },
  {
    situation: "an even newer version followed an announced one",
    listing: LISTING_STATES.NEWER_VERSION,
    announced: ANNOUNCED_VERSIONS.EARLIER_UPDATE,
    isArchived: false,
    isAnnounced: true,
  },
  {
    situation: "the marketplace removed the listing",
    listing: LISTING_STATES.REMOVED,
    announced: ANNOUNCED_VERSIONS.NONE,
    isArchived: false,
    isAnnounced: false,
  },
  {
    situation: "the course is archived",
    listing: LISTING_STATES.NEWER_VERSION,
    announced: ANNOUNCED_VERSIONS.NONE,
    isArchived: true,
    isAnnounced: false,
  },
] as const;

export const UPDATED_COURSE_TITLES = [
  "Workplace safety basics",
  "Data privacy essentials",
] as const;

export const COURSE_UPDATE_NOTICE = {
  SINGLE_COURSE_TITLE: "A marketplace course has a new version",
  SEVERAL_COURSES_TITLE: "Marketplace courses have new versions",
  LINK_PATH: "/content-marketplace",
} as const;
