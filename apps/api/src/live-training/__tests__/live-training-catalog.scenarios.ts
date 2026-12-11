export const CATALOG_TRAININGS = {
  SOON_OFFLINE: "soonOffline",
  ENDED_OFFLINE: "endedOffline",
  LATER_ONLINE_FOR_COURSE: "laterOnlineForCourse",
} as const;

export type CatalogTraining = (typeof CATALOG_TRAININGS)[keyof typeof CATALOG_TRAININGS];

export const CATALOG_FILTERS = {
  NONE: "none",
  STATUS: "status",
  DELIVERY_TYPE: "deliveryType",
  DATE_RANGE: "dateRange",
  LINKED_COURSE: "linkedCourse",
} as const;

export type CatalogFilter = (typeof CATALOG_FILTERS)[keyof typeof CATALOG_FILTERS];

/** Days ahead of now that bound the date-range filter; only the later online training falls in it. */
export const DATE_RANGE_FILTER_DAYS = { start: 2, end: 4 } as const;

export const LATER_TRAINING_STARTS_IN_DAYS = 3;

export const CATALOG_FILTER_CASES = [
  {
    title: "lists every training by start time without filters",
    filter: CATALOG_FILTERS.NONE,
    expected: [
      CATALOG_TRAININGS.SOON_OFFLINE,
      CATALOG_TRAININGS.ENDED_OFFLINE,
      CATALOG_TRAININGS.LATER_ONLINE_FOR_COURSE,
    ],
  },
  {
    title: "lists only ended trainings when filtered by status",
    filter: CATALOG_FILTERS.STATUS,
    expected: [CATALOG_TRAININGS.ENDED_OFFLINE],
  },
  {
    title: "lists only online trainings when filtered by delivery type",
    filter: CATALOG_FILTERS.DELIVERY_TYPE,
    expected: [CATALOG_TRAININGS.LATER_ONLINE_FOR_COURSE],
  },
  {
    title: "lists only trainings overlapping the requested dates",
    filter: CATALOG_FILTERS.DATE_RANGE,
    expected: [CATALOG_TRAININGS.LATER_ONLINE_FOR_COURSE],
  },
  {
    title: "lists only trainings linked to the requested course",
    filter: CATALOG_FILTERS.LINKED_COURSE,
    expected: [CATALOG_TRAININGS.LATER_ONLINE_FOR_COURSE],
  },
] as const;

export const INVALID_DATE_RANGES = {
  ONLY_START: "onlyStart",
  END_BEFORE_START: "endBeforeStart",
} as const;

export type InvalidDateRange = (typeof INVALID_DATE_RANGES)[keyof typeof INVALID_DATE_RANGES];

export const INVALID_DATE_RANGE_CASES = [
  {
    title: "only a start date",
    range: INVALID_DATE_RANGES.ONLY_START,
    message: "liveTraining.errors.invalidDateRange",
  },
  {
    title: "an end date before the start date",
    range: INVALID_DATE_RANGES.END_BEFORE_START,
    message: "liveTraining.errors.invalidSchedule",
  },
] as const;

export const CATALOG_VIEWERS = {
  ADMIN: "admin",
  HOST_TRAINER: "hostTrainer",
  ENROLLED_LEARNER: "enrolledLearner",
  UNENROLLED_LEARNER: "unenrolledLearner",
} as const;

export type CatalogViewer = (typeof CATALOG_VIEWERS)[keyof typeof CATALOG_VIEWERS];

export const VISIBILITY = {
  VISIBLE: "sees",
  HIDDEN: "does not see",
} as const;

export const COURSE_LINKS = {
  LINKED: "linked to a course",
  UNLINKED: "without linked courses",
} as const;

export const VISIBILITY_CASES = [
  {
    viewer: CATALOG_VIEWERS.ADMIN,
    courseLink: COURSE_LINKS.LINKED,
    visibility: VISIBILITY.VISIBLE,
  },
  {
    viewer: CATALOG_VIEWERS.HOST_TRAINER,
    courseLink: COURSE_LINKS.LINKED,
    visibility: VISIBILITY.VISIBLE,
  },
  {
    viewer: CATALOG_VIEWERS.ENROLLED_LEARNER,
    courseLink: COURSE_LINKS.LINKED,
    visibility: VISIBILITY.VISIBLE,
  },
  {
    viewer: CATALOG_VIEWERS.UNENROLLED_LEARNER,
    courseLink: COURSE_LINKS.LINKED,
    visibility: VISIBILITY.HIDDEN,
  },
  {
    viewer: CATALOG_VIEWERS.UNENROLLED_LEARNER,
    courseLink: COURSE_LINKS.UNLINKED,
    visibility: VISIBILITY.VISIBLE,
  },
] as const;

export const FEATURE_GATED_ENDPOINTS = {
  LIST: "list",
  DETAILS: "details",
  CREATE: "create",
  SESSIONS: "sessions",
} as const;

export type FeatureGatedEndpoint =
  (typeof FEATURE_GATED_ENDPOINTS)[keyof typeof FEATURE_GATED_ENDPOINTS];

export const FEATURE_GATED_ENDPOINT_CASES = [
  { title: "listing trainings", endpoint: FEATURE_GATED_ENDPOINTS.LIST },
  { title: "reading a training", endpoint: FEATURE_GATED_ENDPOINTS.DETAILS },
  { title: "scheduling a training", endpoint: FEATURE_GATED_ENDPOINTS.CREATE },
  { title: "reading session history", endpoint: FEATURE_GATED_ENDPOINTS.SESSIONS },
] as const;
