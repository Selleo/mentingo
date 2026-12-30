import { expect, it } from "vitest";

import { groupCompetenciesByCategory } from "./competenciesCatalog.utils";

import type { CompetencyCatalogItem } from "../competencies.types";

const createCompetency = (
  id: string,
  categoryId: string | null,
  categoryName: string | null,
): CompetencyCatalogItem => ({
  id,
  revision: 1,
  archived: false,
  name: id,
  description: "",
  categoryId,
  categoryName,
  levels: [],
  trackCount: 0,
});

it("groups competencies by category name and keeps uncategorized ones last", () => {
  const groups = groupCompetenciesByCategory(
    [
      createCompetency("loose", null, null),
      createCompetency("welding", "safety", "Safety"),
      createCompetency("feedback", "leadership", "Leadership"),
      createCompetency("first-aid", "safety", "Safety"),
    ],
    "en",
  );

  expect(
    groups.map(({ categoryName, competencies }) => [
      categoryName,
      competencies.map((competency) => competency.id),
    ]),
  ).toEqual([
    ["Leadership", ["feedback"]],
    ["Safety", ["welding", "first-aid"]],
    [null, ["loose"]],
  ]);
});
