import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CourseTranslationProgress } from "./CourseTranslationProgress";

describe("CourseTranslationProgress", () => {
  it("renders nothing without an active job", () => {
    const { container, rerender } = renderWith().render(<CourseTranslationProgress />);
    expect(container).toBeEmptyDOMElement();

    rerender(<CourseTranslationProgress status="completed" completedFields={4} totalFields={4} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows preparation before the new job is acknowledged even if a previous job failed", () => {
    renderWith().render(
      <CourseTranslationProgress status="failed" completedFields={7} totalFields={12} isStarting />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Preparing translation");
    expect(screen.queryByText("7 of 12 items")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("stays in preparation while a queued or running job has no known total", () => {
    const { rerender } = renderWith().render(<CourseTranslationProgress status="queued" />);
    expect(screen.getByRole("status")).toHaveTextContent("Preparing translation");

    rerender(<CourseTranslationProgress status="running" completedFields={0} totalFields={0} />);
    expect(screen.getByRole("status")).toHaveTextContent("Preparing translation");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("shows real counts during translation and keeps them while saving", () => {
    const { rerender } = renderWith().render(
      <CourseTranslationProgress status="running" completedFields={3} totalFields={12} />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Translating course");
    expect(screen.getByText("3 of 12 items")).toBeInTheDocument();
    const progressbar = screen.getByRole("progressbar");
    expect(progressbar).toHaveAttribute("aria-valuenow", "25");
    expect(progressbar).toHaveAttribute("aria-valuetext", "3 of 12 items");

    rerender(<CourseTranslationProgress status="running" completedFields={12} totalFields={12} />);
    expect(screen.getByRole("status")).toHaveTextContent("Saving translations");
    expect(screen.getByText("12 of 12 items")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();

    rerender(
      <CourseTranslationProgress status="completed" completedFields={12} totalFields={12} />,
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows the failure distinctly with the count reached", () => {
    renderWith().render(
      <CourseTranslationProgress status="failed" completedFields={7} totalFields={12} />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Translation stopped. Generate translations again to resume.",
    );
    expect(screen.getByText("7 of 12 items")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
