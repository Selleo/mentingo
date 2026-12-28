import { describe, expect, it } from "vitest";

import { getLatestCampaign } from "./phishingCampaigns.utils";

import type { PhishingCampaign } from "./phishingCampaigns.utils";

const createCampaign = (id: string, createdAt: string): PhishingCampaign => ({
  id,
  name: id,
  scenarioId: "course-reminder",
  courseId: "course-1",
  createdBy: "user-1",
  createdAt,
  status: "completed",
  sendWindow: { start: createdAt, end: createdAt },
});

describe("getLatestCampaign", () => {
  it("picks the newest campaign whatever the order", () => {
    const campaigns = [
      createCampaign("old", "2026-01-01T10:00:00Z"),
      createCampaign("new", "2026-03-01T10:00:00Z"),
      createCampaign("middle", "2026-02-01T10:00:00Z"),
    ];

    expect(getLatestCampaign(campaigns)?.id).toBe("new");
    expect(getLatestCampaign([])).toBeUndefined();
  });
});
