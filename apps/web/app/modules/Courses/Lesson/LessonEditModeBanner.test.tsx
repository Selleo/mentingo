import { COURSE_STATUSES, PERMISSIONS } from "@repo/shared";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { LESSON_EDIT_MODE_BANNER_TEST_ID, LessonEditModeBanner } from "./LessonEditModeBanner";

const { accessState, toggleLearningModeMock } = vi.hoisted(() => ({
  accessState: {
    isAdminExperience: true,
    status: "published",
    permissions: [] as string[],
  },
  toggleLearningModeMock: vi.fn(),
}));

vi.mock("~/api/mutations", () => ({
  useToggleCourseStudentMode: () => ({ mutate: toggleLearningModeMock, isPending: false }),
}));

vi.mock("~/api/queries", () => ({
  useCurrentUser: () => ({ data: { permissions: accessState.permissions } }),
}));

vi.mock("~/modules/Courses/context/CourseAccessProvider", () => ({
  useCourseAccessProvider: () => ({
    course: { id: "course-1", status: accessState.status },
    isAdminExperience: accessState.isAdminExperience,
  }),
}));

describe("LessonEditModeBanner", () => {
  beforeEach(() => {
    accessState.isAdminExperience = true;
    accessState.status = COURSE_STATUSES.PUBLISHED;
    accessState.permissions = [PERMISSIONS.LEARNING_MODE_USE];
    toggleLearningModeMock.mockClear();
  });

  it("tells course editors they are in edit mode", () => {
    renderWith().render(<LessonEditModeBanner />);

    expect(screen.getByTestId(LESSON_EDIT_MODE_BANNER_TEST_ID)).toBeInTheDocument();
    expect(screen.getByText("Edit mode")).toBeInTheDocument();
  });

  it("turns on learning mode from the bar", async () => {
    const user = userEvent.setup();

    renderWith().render(<LessonEditModeBanner />);

    await user.click(screen.getByRole("button", { name: "Enter learning mode" }));

    expect(toggleLearningModeMock).toHaveBeenCalledWith({ enabled: true });
  });

  it("keeps learning mode unavailable for draft courses", () => {
    accessState.status = COURSE_STATUSES.DRAFT;

    renderWith().render(<LessonEditModeBanner />);

    expect(screen.getByRole("button", { name: "Enter learning mode" })).toBeDisabled();
  });

  it("is hidden in learning mode and for learners", () => {
    accessState.isAdminExperience = false;

    renderWith().render(<LessonEditModeBanner />);

    expect(screen.queryByTestId(LESSON_EDIT_MODE_BANNER_TEST_ID)).not.toBeInTheDocument();
  });

  it("is hidden for editors who cannot use learning mode", () => {
    accessState.permissions = [];

    renderWith().render(<LessonEditModeBanner />);

    expect(screen.queryByTestId(LESSON_EDIT_MODE_BANNER_TEST_ID)).not.toBeInTheDocument();
  });
});
