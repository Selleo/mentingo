import { z } from "zod";

import type { DraftEdit, LiveCreatorItem } from "./liveCreator.types";
import type {
  CompetenciesCommand,
  CompetencyCatalogItem,
  CompetencyCategory,
  CompetencyTrackItem,
} from "../Competencies/competencies.types";

const named = z.object({ name: z.string().default("") });
const competencyFields = named.extend({
  description: z.string().default(""),
  categoryId: z.string().nullable().default(null),
  levels: z
    .array(
      z.object({
        id: z.string(),
        name: z.string().default(""),
        conditions: z
          .array(
            z.object({
              id: z.string(),
              kind: z.enum(["course", "document", "observation"]),
              description: z.string().default(""),
              resourceId: z.string().optional(),
              verifierIds: z.array(z.string()).optional(),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
});
const profileFields = named.extend({
  description: z.string().default(""),
  requirements: z.array(z.object({ competencyId: z.string(), levelId: z.string() })).default([]),
});

export function projectCompetencyDraft(
  item: LiveCreatorItem,
  items: LiveCreatorItem[],
  original?: CompetencyCatalogItem,
): CompetencyCatalogItem | undefined {
  const parsed = competencyFields.safeParse(item.value);
  if (!parsed.success) return undefined;
  const linkedProfiles = items.filter((candidate) => {
    if (candidate.kind !== "profile" || candidate.operation === "delete") return false;
    if (item.baseRevision !== undefined && candidate.baseRevision !== undefined) return false;
    const profile = profileFields.safeParse(candidate.value);
    return (
      profile.success &&
      profile.data.requirements.some((requirement) => requirement.competencyId === item.id)
    );
  });
  const category = items.find(
    (candidate) => candidate.kind === "category" && candidate.id === parsed.data.categoryId,
  );
  const resolveCategoryName = () => {
    if (typeof category?.value.name === "string") return category.value.name;

    return original?.categoryId === parsed.data.categoryId ? original.categoryName : null;
  };
  return {
    ...original,
    ...parsed.data,
    id: item.id,
    categoryName: resolveCategoryName(),
    archived: original?.archived ?? false,
    trackCount:
      (item.baseRevision === undefined ? 0 : (original?.trackCount ?? 0)) + linkedProfiles.length,
    revision: item.baseRevision ?? original?.revision ?? 0,
  };
}
export function projectProfileDraft(
  item: LiveCreatorItem,
  original?: CompetencyTrackItem,
): CompetencyTrackItem | undefined {
  const parsed = profileFields.safeParse(item.value);
  if (!parsed.success) return undefined;
  return {
    ...parsed.data,
    id: item.id,
    assignedPeopleCount: original?.assignedPeopleCount ?? 0,
    revision: item.baseRevision ?? original?.revision ?? 0,
  };
}
export function projectCategoryDraft(
  item: LiveCreatorItem,
  original?: CompetencyCategory,
): CompetencyCategory | undefined {
  const parsed = named.safeParse(item.value);
  if (!parsed.success) return undefined;
  return {
    ...parsed.data,
    id: item.id,
    competencyCount: original?.competencyCount ?? 0,
    revision: item.baseRevision ?? original?.revision ?? 0,
  };
}

type PageFilters = { page?: number; ids?: string[]; search?: string };
export function projectCatalogPage<Row extends { id: string; name: string }>(
  page: { data: Row[]; pagination: { totalItems: number } },
  kind: LiveCreatorItem["kind"],
  items: LiveCreatorItem[],
  filters: PageFilters,
  convert: (item: LiveCreatorItem, original?: Row) => Row | undefined,
  matches: (row: Row) => boolean = () => true,
) {
  const drafts = items.filter((item) => item.kind === kind);
  const originalById = new Map(page.data.map((row) => [row.id, row]));
  const pending: Row[] = [];
  for (const item of drafts) {
    if (item.operation === "delete") continue;
    const original = originalById.get(item.id);
    if (!original && !filters.ids && ((filters.page ?? 1) > 1 || item.baseRevision)) continue;
    if (filters.ids && !filters.ids.includes(item.id)) continue;
    const row = convert(item, original);
    if (
      row &&
      matches(row) &&
      row.name.toLocaleLowerCase().includes((filters.search ?? "").toLocaleLowerCase())
    )
      pending.push(row);
  }
  const touched = new Set(drafts.map((item) => item.id));
  const rows = [...pending, ...page.data.filter((row) => !touched.has(row.id))];
  return {
    data: rows,
    pagination: {
      ...page.pagination,
      totalItems: Math.max(
        rows.length,
        page.pagination.totalItems + rows.length - page.data.length,
      ),
    },
  };
}

export function editCompetencyCommand(
  command: CompetenciesCommand,
  items: LiveCreatorItem[],
  newId: () => string,
): { id: string; edit: DraftEdit } {
  const build = (
    kind: LiveCreatorItem["kind"],
    value: LiveCreatorItem["value"],
    id?: string,
    revision?: number,
    operation: LiveCreatorItem["operation"] = "upsert",
  ) => {
    const existing = id ? items.find((item) => item.id === id && item.kind === kind) : undefined;
    const address = id ?? newId();
    if (operation === "delete" && existing && existing.baseRevision === undefined)
      return { id: address, edit: { items: [], removeIds: [address] } };
    const baseRevision = existing ? existing.baseRevision : revision;
    return {
      id: address,
      edit: {
        items: [
          {
            ...existing,
            id: address,
            kind,
            value,
            operation,
            ...(baseRevision === undefined ? {} : { baseRevision }),
          },
        ],
      },
    };
  };
  switch (command.operation) {
    case "save_category":
      return build("category", { name: command.name }, command.id, command.revision ?? undefined);
    case "save_competency":
      return build("competency", command.value, command.id, command.revision ?? undefined);
    case "save_track":
      return build("profile", command.value, command.id, command.revision ?? undefined);
    case "delete_category":
      return build("category", {}, command.id, command.revision, "delete");
    case "delete_competency":
      return build("competency", {}, command.id, command.revision, "delete");
    case "delete_track":
      return build("profile", {}, command.id, command.revision, "delete");
    case "settings":
      return build(
        "settings",
        { warningDays: command.warningDays },
        items.find((item) => item.kind === "settings")?.id,
      );
    default:
      throw new Error("liveCreator.unsupported");
  }
}
