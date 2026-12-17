import { DIRECTORY_SYNC_CONNECTION_STATUSES } from "@repo/shared";

export const LAST_SUCCESSFUL_SYNC_AT = "2026-01-01T00:00:00.000Z";

export const STALE_RUN_AGE_MILLISECONDS = 3 * 60 * 60 * 1000;

export const DEFAULT_TENANT_DIRECTORY_USER = {
  externalId: "google-user-anna",
  email: "anna@workspace.test",
} as const;

export const OTHER_TENANT_DIRECTORY_USER = {
  externalId: "google-user-bob",
  email: "bob@other-workspace.test",
} as const;

export const SCHEDULED_CONNECTION_CASES = [
  {
    title: "schedules a failing connection that synced before",
    status: DIRECTORY_SYNC_CONNECTION_STATUSES.FAILING,
    directoryCustomerId: "C0workspace",
    expectedScheduledRunCount: 1,
  },
  {
    title: "does not schedule a connection waiting for verification",
    status: DIRECTORY_SYNC_CONNECTION_STATUSES.PENDING_VERIFICATION,
    directoryCustomerId: null,
    expectedScheduledRunCount: 0,
  },
  {
    title: "does not schedule an active connection whose directory was never verified",
    status: DIRECTORY_SYNC_CONNECTION_STATUSES.ACTIVE,
    directoryCustomerId: null,
    expectedScheduledRunCount: 0,
  },
] as const;
