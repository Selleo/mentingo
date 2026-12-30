import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import i18next from "~/utils/mocks/i18next.mock";
import { renderWith } from "~/utils/testUtils";

import { ProfileAchievements } from "./ProfileAchievements";

const completedAchievement = {
  id: "achievement-1",
  title: "First course",
  description: "Complete a course",
  icon: "trophy",
  progress: 1,
  levels: [{ threshold: 1, earnedAt: "2026-01-15T10:00:00.000Z", badgeImageUrl: null }],
};

vi.mock("~/hooks/usePermissions", () => ({ usePermissions: () => ({ hasAccess: true }) }));
vi.mock("~/api/queries/useGlobalSettings", () => ({
  useGlobalSettings: () => ({ data: { gamificationEnabled: true } }),
}));
vi.mock("~/api/queries/useUserGamificationProfile", () => ({
  useUserGamificationProfile: () => ({
    data: { level: 3, achievements: [completedAchievement] },
    isError: false,
    refetch: vi.fn(),
  }),
}));

describe("ProfileAchievements", () => {
  it("keeps the level and earned summary once every achievement is completed", () => {
    renderWith({ withQuery: true }).render(<ProfileAchievements userId="user-1" />);

    const earnedSummary = i18next.t("profileView.badges.earnedCount", { earned: 1, total: 1 });
    const level = i18next.t("gamification.level", { level: 3 });

    expect(screen.getByText(`${earnedSummary} · ${level}`)).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
