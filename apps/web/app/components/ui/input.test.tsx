import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Input } from "./input";

describe("Input", () => {
  it("gives text inputs the design system field look", () => {
    render(<Input aria-label="Title" />);

    expect(screen.getByRole("textbox", { name: "Title" })).toHaveClass(
      "bg-mds-bg-field",
      "border-mds-border-strong",
      "rounded-mds-field",
    );
  });

  it("keeps radios out of the text field look so callers can size them", () => {
    render(<Input type="radio" aria-label="Correct answer" className="size-4" />);

    const radio = screen.getByRole("radio", { name: "Correct answer" });

    expect(radio).toHaveClass("size-4");
    expect(radio).not.toHaveClass("bg-mds-bg-field");
    expect(radio).not.toHaveClass("px-mds-24");
  });

  it("keeps checkboxes out of the text field look", () => {
    render(<Input type="checkbox" aria-label="Accept" />);

    expect(screen.getByRole("checkbox", { name: "Accept" })).not.toHaveClass("bg-mds-bg-field");
  });
});
