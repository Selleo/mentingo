import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { COURSE_SETTINGS_HANDLES } from "../../../../../e2e/data/courses/handles";

import { CourseStatusSetting } from "./CourseStatusSetting";

const mocks = vi.hoisted(() => ({
  updateCourse: vi.fn(),
}));

vi.mock("~/api/mutations/admin/useUpdateCourse", () => ({
  useUpdateCourse: () => ({ mutateAsync: mocks.updateCourse, isPending: false }),
}));

const statusProps = {
  courseId: "course-1",
  idOrSlug: "course-slug",
  language: "en" as const,
  status: "draft" as const,
};

describe("CourseStatusSetting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateCourse.mockResolvedValue({});
  });

  it("shows the current status", () => {
    renderWith().render(<CourseStatusSetting {...statusProps} />);

    expect(
      screen.getByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD_STATUS_SELECT),
    ).toHaveTextContent("Draft");
  });

  it("saves a new status as soon as it is picked", async () => {
    const user = userEvent.setup();
    renderWith().render(<CourseStatusSetting {...statusProps} />);

    await user.click(screen.getByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD_STATUS_SELECT));
    await user.click(screen.getByTestId(COURSE_SETTINGS_HANDLES.statusOption("private")));

    expect(mocks.updateCourse).toHaveBeenCalledWith({
      courseId: "course-1",
      data: { status: "private", language: "en" },
      courseOverviewCache: { idOrSlug: "course-slug", language: "en" },
    });
  });

  it("explains every status in the info tooltip", async () => {
    const user = userEvent.setup();
    renderWith().render(<CourseStatusSetting {...statusProps} />);

    await user.hover(screen.getByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD_STATUS_INFO));

    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent(/Draft/);
    expect(tooltip).toHaveTextContent(/Private/);
    expect(tooltip).toHaveTextContent(/Published/);
  });
});
