import { z } from "zod";

import { withSavedVerifiers } from "./savedVerifiers";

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
  const parsed = competencyFields.safeParse(withSavedVerifiers(item.value, original));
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
/**
 * Puts the draft into a page of saved records. Changed records keep their place and new ones come
 * first. With `saved`, the first page also shows changes that belong to other pages, and records
 * AI removes stay visible.
 */
export function projectCatalogPage<Row extends { id: string; name: string }>(
  page: { data: Row[]; pagination: { totalItems: number } },
  kind: LiveCreatorItem["kind"],
  items: LiveCreatorItem[],
  filters: PageFilters,
  convert: (item: LiveCreatorItem, original?: Row) => Row | undefined,
  matches: (row: Row) => boolean = () => true,
  saved?: Row[],
) {
  const search = (filters.search ?? "").toLocaleLowerCase();
  const isFirstPage = (filters.page ?? 1) === 1;
  const drafts = new Map(items.filter((item) => item.kind === kind).map((item) => [item.id, item]));
  const project = (item: LiveCreatorItem, original?: Row) => {
    if (item.operation === "delete") return saved ? original : undefined;
    const row = convert(item, original);
    return row && matches(row) && row.name.toLocaleLowerCase().includes(search) ? row : undefined;
  };
  const kept = page.data.flatMap((row) => {
    const item = drafts.get(row.id);
    return item ? (project(item, row) ?? []) : [row];
  });
  const onPage = new Set(page.data.map(({ id }) => id));
  const added: Row[] = [];
  const elsewhere: Row[] = [];
  for (const item of drafts.values()) {
    if (onPage.has(item.id)) continue;
    if (filters.ids && !filters.ids.includes(item.id)) continue;
    if (!filters.ids && (!isFirstPage || (item.baseRevision && !saved))) continue;
    const row = project(
      item,
      saved?.find(({ id }) => id === item.id),
    );
    if (!row) continue;
    // A removed record keeps its saved values, which the filters have not seen on this page.
    if (!matches(row) || !row.name.toLocaleLowerCase().includes(search)) continue;
    (item.baseRevision ? elsewhere : added).push(row);
  }
  const rows = [...added, ...elsewhere, ...kept];
  return {
    data: rows,
    pagination: {
      ...page.pagination,
      totalItems: Math.max(
        rows.length,
        page.pagination.totalItems + added.length + kept.length - page.data.length,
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
