import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CompetenciesTrackPeopleDialog } from "./CompetenciesTrackPeopleDialog";

import type { CompetencyTrackItem } from "../competencies.types";

const { execute } = vi.hoisted(() => ({ execute: vi.fn() }));

vi.mock("~/api/api-client", () => ({ ApiClient: { api: {} } }));
vi.mock("~/api/mutations/useExecuteCompetenciesCommand", () => ({
  useExecuteCompetenciesCommand: () => ({ mutate: execute, isPending: false }),
}));
vi.mock("~/api/queries/useCompetenciesConfiguration", () => ({
  useCompetenciesConfiguration: () => ({ data: { maxTracksPerPerson: 2 } }),
}));
vi.mock("~/api/queries/useCompetencyPeople", () => ({
  useCompetencyPeople: () => ({
    data: {
      data: [
        { id: "anna", name: "Anna Nowak", tracks: [{ id: "seller", name: "Seller" }] },
        {
          id: "piotr",
          name: "Piotr Lis",
          tracks: [
            { id: "seller", name: "Seller" },
            { id: "leader", name: "Team leader" },
          ],
        },
        {
          id: "ewa",
          name: "Ewa Mazur",
          tracks: [
            { id: "seller", name: "Seller" },
            { id: "cashier", name: "Cashier" },
          ],
        },
      ],
      pagination: { totalItems: 3, page: 1, perPage: 10 },
    },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

const track = { id: "leader", name: "Team leader" } as CompetencyTrackItem;

beforeEach(() => execute.mockReset());

it("adds and removes the profile without touching a person's other profiles", async () => {
  renderWith({ withTheme: true }).render(
    <CompetenciesTrackPeopleDialog track={track} onClose={vi.fn()} />,
  );

  await userEvent.click(screen.getByRole("checkbox", { name: /Anna Nowak/ }));
  expect(execute).toHaveBeenLastCalledWith({
    operation: "assign_tracks",
    subjectId: "anna",
    trackIds: ["seller", "leader"],
  });

  await userEvent.click(screen.getByRole("checkbox", { name: /Piotr Lis/ }));
  expect(execute).toHaveBeenLastCalledWith({
    operation: "assign_tracks",
    subjectId: "piotr",
    trackIds: ["seller"],
  });
});

it("blocks people who already hold the most profiles allowed", () => {
  renderWith({ withTheme: true }).render(
    <CompetenciesTrackPeopleDialog track={track} onClose={vi.fn()} />,
  );

  expect(screen.getByRole("checkbox", { name: /Ewa Mazur/ })).toBeDisabled();
});
