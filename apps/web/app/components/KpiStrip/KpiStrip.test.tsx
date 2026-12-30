import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { KpiStrip } from "./KpiStrip";

describe("KpiStrip", () => {
  it("shows each figure with its unit, caption and link", () => {
    render(
      <MemoryRouter>
        <KpiStrip
          ariaLabel="Key figures"
          items={[
            {
              key: "active",
              label: "Active learners",
              value: 10,
              unit: "/ 77",
              caption: "last 30 days",
              link: { to: "/reports", label: "Details" },
              testId: "active",
            },
            { key: "certificates", label: "Certificates", value: 3, testId: "certificates" },
          ]}
        />
      </MemoryRouter>,
    );

    const activeCell = within(screen.getByTestId("active"));
    expect(screen.getByRole("region", { name: "Key figures" })).toBeInTheDocument();
    expect(activeCell.getByText("/ 77")).toBeInTheDocument();
    expect(activeCell.getByText("last 30 days")).toBeInTheDocument();
    expect(activeCell.getByRole("link", { name: "Details" })).toHaveAttribute("href", "/reports");
    expect(within(screen.getByTestId("certificates")).queryByRole("link")).not.toBeInTheDocument();
  });

  it("draws an empty bar for an unknown rate and none when there is no rate", () => {
    render(
      <KpiStrip
        ariaLabel="Key figures"
        items={[
          { key: "score", label: "Score", value: "–", rate: null, testId: "score" },
          { key: "people", label: "People", value: 5, testId: "people" },
        ]}
      />,
    );

    expect(screen.getByTestId("score").querySelector("[role=progressbar]")).not.toBeNull();
    expect(screen.getByTestId("people").querySelector("[role=progressbar]")).toBeNull();
  });
});
