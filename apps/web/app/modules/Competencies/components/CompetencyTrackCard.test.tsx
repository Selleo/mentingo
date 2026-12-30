import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CompetencyTrackCard } from "./CompetencyTrackCard";

import type { CompetencyCatalogItem, CompetencyTrackItem } from "../competencies.types";

const competency: CompetencyCatalogItem = {
  id: "feedback",
  revision: 1,
  archived: false,
  name: "Giving feedback",
  description: "",
  categoryId: null,
  categoryName: null,
  levels: [
    { id: "basic", name: "Basic", conditions: [] },
    { id: "independent", name: "Independent", conditions: [] },
  ],
  trackCount: 1,
};

const track = {
  id: "leader",
  revision: 1,
  name: "Team leader",
  description: "",
  assignedPeopleCount: 3,
  requirements: [{ competencyId: "feedback", levelId: "independent" }],
} as CompetencyTrackItem;

it("shows the required level of each competency and opens the editor", async () => {
  const onEdit = vi.fn();
  renderWith({ withTheme: true }).render(
    <CompetencyTrackCard
      track={track}
      competencies={new Map([[competency.id, competency]])}
      onEdit={onEdit}
    />,
  );

  expect(screen.getByText("Giving feedback")).toBeVisible();
  expect(screen.getByText("Employees: 3")).toBeVisible();
  expect(screen.getByText("Independent")).toBeVisible();
  expect(screen.queryByText("Basic")).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Team leader" }));
  expect(onEdit).toHaveBeenCalledWith(track);
});

it("offers assigning people without opening the editor", async () => {
  const onEdit = vi.fn();
  const onAssignPeople = vi.fn();
  renderWith({ withTheme: true }).render(
    <CompetencyTrackCard
      track={track}
      competencies={new Map([[competency.id, competency]])}
      onEdit={onEdit}
      onAssignPeople={onAssignPeople}
    />,
  );

  await userEvent.click(screen.getByRole("button", { name: "Assign people: Team leader" }));
  expect(onAssignPeople).toHaveBeenCalledWith(track);
  expect(onEdit).not.toHaveBeenCalled();
});
