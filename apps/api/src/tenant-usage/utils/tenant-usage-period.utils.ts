import { TENANT_USAGE_WINDOW_DAYS } from "@repo/shared";

import type { TenantUsagePeriods } from "../tenant-usage.types";
import type { TenantUsageWindow } from "@repo/shared";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** The selected window ending now, and the equally long window right before it (for trends). */
export function buildTenantUsagePeriods(window: TenantUsageWindow, now: Date): TenantUsagePeriods {
  const days = TENANT_USAGE_WINDOW_DAYS[window];
  const until = now.getTime();
  const currentSince = until - days * DAY_IN_MS;
  const previousSince = currentSince - days * DAY_IN_MS;

  return {
    days,
    current: {
      since: new Date(currentSince).toISOString(),
      until: new Date(until).toISOString(),
    },
    previous: {
      since: new Date(previousSince).toISOString(),
      until: new Date(currentSince).toISOString(),
    },
  };
}
