import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CompetenciesMatrix } from "./CompetenciesMatrix";

import type { CompetencyMatrixPage } from "../competencies.types";

const levels = [
  { id: "basic", name: "Basic", conditions: [] },
  { id: "independent", name: "Independent", conditions: [] },
];

const matrix = {
  data: [
    {
      person: { id: "anna", name: "Anna Nowak" },
      cells: [
        {
          competencyId: "feedback",
          requiredLevelId: "independent",
          currentLevelId: "independent",
          met: true,
          expiring: false,
          metUntil: null,
        },
        {
          competencyId: "sales",
          requiredLevelId: "independent",
          currentLevelId: "basic",
          met: false,
          expiring: false,
          metUntil: null,
        },
      ],
    },
  ],
  track: {
    id: "leader",
    name: "Team leader",
    requirements: [
      { competencyId: "feedback", levelId: "independent" },
      { competencyId: "sales", levelId: "independent" },
    ],
  },
  competencies: [
    { id: "feedback", name: "Giving feedback", levels },
    { id: "sales", name: "Negotiation", levels },
  ],
} as unknown as CompetencyMatrixPage;

it("shows the levels of missing requirements and the person's readiness", async () => {
  const onPersonOpen = vi.fn();
  renderWith({ withTheme: true }).render(
    <CompetenciesMatrix matrix={matrix} onPersonOpen={onPersonOpen} />,
  );

  expect(screen.getByText("Team leader")).toBeVisible();
  expect(screen.getByText("1/2")).toBeVisible();
  expect(screen.queryByText("2/2")).not.toBeInTheDocument();
  expect(screen.getByText("50%")).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Competency gap. Level: Basic · required: Independent" }),
  ).toBeVisible();

  await userEvent.click(screen.getByRole("button", { name: /Anna Nowak/ }));
  expect(onPersonOpen).toHaveBeenCalledWith("anna");
});
