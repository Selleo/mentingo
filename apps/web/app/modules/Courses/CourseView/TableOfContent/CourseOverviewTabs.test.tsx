import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import CourseOverviewTabs, { COURSE_OVERVIEW_TABS } from "./CourseOverviewTabs";

describe("CourseOverviewTabs", () => {
  it("shows the chat tab to learners and selects it", async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();

    renderWith().render(
      <CourseOverviewTabs
        activeTab={COURSE_OVERVIEW_TABS.TOC}
        canShowChat
        canShowStatistics={false}
        canShowStudents={false}
        onTabChange={onTabChange}
      />,
    );

    expect(screen.queryByRole("button", { name: "Statistics" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Discussion" }));

    expect(onTabChange).toHaveBeenCalledWith(COURSE_OVERVIEW_TABS.CHAT);
  });
});
