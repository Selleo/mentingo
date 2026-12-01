import { TENANT_STATUSES } from "@repo/shared";

export const ACCESS_ENDED_PAGE_URL = "https://platform.example.com/trial-ended/token";

export const ACCESS_END_STATES = {
  PASSED: "passed",
  AHEAD: "ahead",
  NOT_SET: "not_set",
} as const;

export const ACCESS_ENDED_PAGE_SCENARIOS = [
  {
    behaviour: "returns the page once the access end date has passed",
    accessEnd: ACCESS_END_STATES.PASSED,
    status: TENANT_STATUSES.INACTIVE,
    accessEndedPageUrl: ACCESS_ENDED_PAGE_URL,
    expectedUrl: ACCESS_ENDED_PAGE_URL,
  },
  {
    behaviour: "returns no page while access is still running",
    accessEnd: ACCESS_END_STATES.AHEAD,
    status: TENANT_STATUSES.ACTIVE,
    accessEndedPageUrl: ACCESS_ENDED_PAGE_URL,
    expectedUrl: null,
  },
  {
    behaviour: "returns no page for a tenant deactivated without an access end date",
    accessEnd: ACCESS_END_STATES.NOT_SET,
    status: TENANT_STATUSES.INACTIVE,
    accessEndedPageUrl: ACCESS_ENDED_PAGE_URL,
    expectedUrl: null,
  },
  {
    behaviour: "returns no page when none is set",
    accessEnd: ACCESS_END_STATES.PASSED,
    status: TENANT_STATUSES.INACTIVE,
    accessEndedPageUrl: null,
    expectedUrl: null,
  },
];

export const INVALID_ACCESS_ENDED_PAGE_URLS = [
  { invalidValue: "a non-web url", url: "ftp://platform.example.com/trial-ended/token" },
  { invalidValue: "a javascript url", url: "javascript:alert(1)" },
  { invalidValue: "a relative path", url: "/trial-ended/token" },
];
