import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CourseGenerationInteraction } from "./CourseGenerationInteraction";

describe("CourseGenerationInteraction", () => {
  it("starts with the composer and hides empty review and execution panels", () => {
    renderWith().render(
      <CourseGenerationInteraction
        hasExistingContent={false}
        hasWork={false}
        activity={null}
        review={<div>Review panel</div>}
        activityAndQuestions={<div>Execution panel</div>}
        composer={<textarea aria-label="Generation request" />}
      />,
    );
    expect(screen.getByRole("textbox", { name: "Generation request" })).toBeVisible();
    expect(screen.getByText(/Describe the topic/)).toBeVisible();
    expect(screen.queryByText("Review panel")).not.toBeInTheDocument();
    expect(screen.queryByText("Execution panel")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("returns to the latest turn from history without sending a message", () => {
    renderWith().render(
      <CourseGenerationInteraction
        hasExistingContent
        hasWork
        activity={null}
        history={<p>Earlier message</p>}
        review={null}
        activityAndQuestions={null}
        composer={<textarea aria-label="Draft" defaultValue="Keep my draft" />}
      />,
    );

    const viewport = screen.getByRole("region");
    Object.defineProperty(viewport, "scrollHeight", { value: 1000 });
    Object.defineProperty(viewport, "clientHeight", { value: 250 });
    fireEvent.scroll(viewport, { target: { scrollTop: 100 } });
    fireEvent.click(screen.getByRole("button", { name: "Back to latest" }));

    expect(viewport).toHaveFocus();
    expect(viewport.scrollTop).toBeGreaterThanOrEqual(750);
    expect(screen.queryByRole("button", { name: "Back to latest" })).toBeNull();
    expect(screen.getByRole("textbox")).toHaveValue("Keep my draft");
  });

  it("keeps author questions and review accessible alongside follow-up input", () => {
    renderWith().render(
      <CourseGenerationInteraction
        hasExistingContent
        hasWork
        activity="waiting"
        history={<p>Add a worked example.</p>}
        review={<button type="button">Review lesson changes</button>}
        activityAndQuestions={<button type="button">Retry diagram generation</button>}
        composer={<textarea aria-label="Follow-up request" />}
      />,
    );
    expect(screen.getByText("Add a worked example.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Review lesson changes" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Retry diagram generation" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Follow-up request" })).toBeVisible();
    expect(screen.getByRole("status")).toBeVisible();
  });
});
