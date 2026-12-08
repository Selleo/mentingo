import { createRemixStub } from "@remix-run/testing";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import ModernCourseCard from "./ModernCourseCard";

vi.mock("~/hooks/usePermissions", () => ({ usePermissions: () => ({ hasAccess: false }) }));

describe("ModernCourseCard picker variant", () => {
  it("keeps a playing trailer visible after the pointer leaves the card", () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => undefined);

    const { container } = renderWith().render(
      <ModernCourseCard
        id="course-1"
        title="Leadership"
        trailerUrl="https://example.test/trailer.mp4"
        variant="picker"
        mediaState="play"
        onSelect={vi.fn()}
      />,
    );
    const video = container.querySelector("video");
    if (!video) throw new Error("Expected a trailer video");

    fireEvent.playing(video);
    expect(video).toHaveClass("opacity-100");

    fireEvent.mouseLeave(screen.getByTestId("Leadership"));

    expect(video).toHaveClass("opacity-100");
  });

  it("keeps the title on the card while the trailer plays", () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => undefined);

    const { container } = renderWith().render(
      <ModernCourseCard
        id="course-1"
        title="Leadership"
        trailerUrl="https://example.test/trailer.mp4"
        variant="picker"
        mediaState="play"
        onSelect={vi.fn()}
      />,
    );
    const video = container.querySelector("video");
    if (!video) throw new Error("Expected a trailer video");

    fireEvent.playing(video);

    const titleOverlay = screen.getByRole("heading", { name: "Leadership" }).parentElement;
    expect(titleOverlay).not.toHaveStyle({ opacity: "0" });
  });
});

describe("ModernCourseCard carousel variant", () => {
  const renderCard = (progressPercent?: number, dueDate?: Date) => {
    const RemixStub = createRemixStub([
      {
        path: "/",
        Component: () => (
          <ModernCourseCard
            id="course-1"
            title="Leadership"
            progressPercent={progressPercent}
            dueDate={dueDate}
          />
        ),
      },
    ]);

    return renderWith().render(<RemixStub />);
  };

  it("shows no progress bar for a course that has not been started", () => {
    renderCard();

    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("shows the completion of a course in progress on its progress bar", () => {
    renderCard(42);

    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "42");
  });

  it("marks a course assigned with a due date", () => {
    renderCard(42, new Date("2026-12-20"));

    expect(screen.getByText("Assigned")).toBeInTheDocument();
  });

  it("shows only the completed badge for an assigned course that is finished", () => {
    renderCard(100, new Date("2026-12-20"));

    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.queryByText("Assigned")).not.toBeInTheDocument();
  });
});
