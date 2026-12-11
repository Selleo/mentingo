import { COURSE_STATUSES } from "@repo/shared";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { EditModeBanner } from "./EditModeBanner";

const { accessState, toggleLearningModeMock } = vi.hoisted(() => ({
  accessState: { isAdminExperience: true, status: "published" },
  toggleLearningModeMock: vi.fn(),
}));

vi.mock("./EditContentAction", () => ({
  EditContentAction: () => <button type="button">Edit content</button>,
}));

vi.mock("~/api/mutations/useToggleCourseStudentMode", () => ({
  useToggleCourseStudentMode: () => ({ mutate: toggleLearningModeMock, isPending: false }),
}));

vi.mock("~/modules/Courses/context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => ({
    course: { id: "course-1", status: accessState.status },
    isAdminExperience: accessState.isAdminExperience,
  }),
}));

describe("EditModeBanner", () => {
  beforeEach(() => {
    accessState.isAdminExperience = true;
    accessState.status = COURSE_STATUSES.PUBLISHED;
    toggleLearningModeMock.mockClear();
  });

  it("tells course editors they can click elements to edit them", () => {
    renderWith().render(<EditModeBanner language="en" />);

    expect(screen.getByText("Edit mode")).toBeInTheDocument();
    expect(screen.getByText("Click an element to change it")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit content" })).toBeInTheDocument();
  });

  it("turns on learning mode from the bar", async () => {
    const user = userEvent.setup();

    renderWith().render(<EditModeBanner language="en" />);

    await user.click(screen.getByRole("button", { name: "Enter learning mode" }));

    expect(toggleLearningModeMock).toHaveBeenCalledWith({ enabled: true });
  });

  it("keeps learning mode unavailable for draft courses", () => {
    accessState.status = COURSE_STATUSES.DRAFT;

    renderWith().render(<EditModeBanner language="en" />);

    expect(screen.getByRole("button", { name: "Enter learning mode" })).toBeDisabled();
  });

  it("is hidden outside the editor view", () => {
    accessState.isAdminExperience = false;

    renderWith().render(<EditModeBanner language="en" />);

    expect(screen.queryByText("Edit mode")).not.toBeInTheDocument();
  });
});
