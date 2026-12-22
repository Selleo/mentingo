import { render, screen } from "@testing-library/react";
import { CircleDollarSign } from "lucide-react";
import { describe, expect, it } from "vitest";

import { StatusBadge } from "./status-badge";

describe("StatusBadge", () => {
  it("shows the label with a decorative icon", () => {
    const { container } = render(
      <StatusBadge variant="success" icon={CircleDollarSign}>
        Free
      </StatusBadge>,
    );

    expect(screen.getByText("Free")).toHaveClass("bg-success-600", "text-white");
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("uses the accent variant by default and works without an icon", () => {
    const { container } = render(<StatusBadge>Assigned</StatusBadge>);

    expect(screen.getByText("Assigned")).toHaveClass("bg-mds-accent");
    expect(container.querySelector("svg")).toBeNull();
  });
});
