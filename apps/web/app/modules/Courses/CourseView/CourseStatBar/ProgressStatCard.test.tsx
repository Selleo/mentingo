import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import ProgressStatCard from "./ProgressStatCard";

describe("ProgressStatCard", () => {
  it("renders remaining time and chapter progress for learner experience", () => {
    renderWith().render(
      <ProgressStatCard
        completedChapterCount={1}
        courseChapterCount={3}
        progressPercentage={33}
        isAttemptCompleted={false}
        isDraftCourse={false}
        isAdminExperience={false}
        onEnterLearningMode={vi.fn()}
        timeLeftSeconds={5_400}
      />,
    );

    expect(screen.getByText("Your progress")).toBeInTheDocument();
    expect(screen.getByText("About 1 h 30 min left.")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "1 of 3 chapters" })).toHaveAttribute(
      "aria-valuenow",
      "33",
    );
    expect(screen.getByText("33%")).toBeInTheDocument();
  });

  it("shows a finished message instead of zero remaining time for a completed course", () => {
    renderWith().render(
      <ProgressStatCard
        completedChapterCount={3}
        courseChapterCount={3}
        progressPercentage={100}
        isAttemptCompleted
        isDraftCourse={false}
        isAdminExperience={false}
        onEnterLearningMode={vi.fn()}
        timeLeftSeconds={0}
      />,
    );

    expect(screen.getByText("Course finished")).toBeInTheDocument();
    expect(screen.queryByText(/left\./)).not.toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("keeps a completed course finished after a chapter is added to it", () => {
    renderWith().render(
      <ProgressStatCard
        completedChapterCount={3}
        courseChapterCount={4}
        progressPercentage={100}
        isAttemptCompleted
        isDraftCourse={false}
        isAdminExperience={false}
        onEnterLearningMode={vi.fn()}
        timeLeftSeconds={1_800}
      />,
    );

    expect(screen.getByText("Course finished")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "3 of 4 chapters" })).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("lets admins enter learning mode instead of showing learner progress details", async () => {
    const user = userEvent.setup();
    const onEnterLearningMode = vi.fn();

    renderWith().render(
      <ProgressStatCard
        completedChapterCount={1}
        courseChapterCount={3}
        progressPercentage={33}
        isAttemptCompleted={false}
        isDraftCourse={false}
        isAdminExperience
        onEnterLearningMode={onEnterLearningMode}
        timeLeftSeconds={5_400}
      />,
    );

    // WCAG 1.4.3: the admin view keeps text readable instead of fading it with opacity.
    expect(screen.getByText("Your progress").closest("[class*='opacity-']")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Enter learning mode" }));

    expect(onEnterLearningMode).toHaveBeenCalledOnce();
  });

  it("does not let admins enter learning mode for draft courses", async () => {
    const onEnterLearningMode = vi.fn();

    renderWith().render(
      <ProgressStatCard
        completedChapterCount={1}
        courseChapterCount={3}
        progressPercentage={33}
        isAttemptCompleted={false}
        isDraftCourse
        isAdminExperience
        onEnterLearningMode={onEnterLearningMode}
        timeLeftSeconds={5_400}
      />,
    );

    await userEvent.setup().click(screen.getByRole("button", { name: "Enter learning mode" }));

    expect(onEnterLearningMode).not.toHaveBeenCalled();
  });

  it("hides the remaining time when the course has no time estimate", () => {
    renderWith().render(
      <ProgressStatCard
        completedChapterCount={1}
        courseChapterCount={2}
        progressPercentage={50}
        isAttemptCompleted={false}
        isDraftCourse={false}
        isAdminExperience={false}
        onEnterLearningMode={vi.fn()}
        timeLeftSeconds={0}
      />,
    );

    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.queryByText(/left\./)).not.toBeInTheDocument();
  });
});
