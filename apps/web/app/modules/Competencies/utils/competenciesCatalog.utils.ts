import { BookOpen, Eye, FileText } from "lucide-react";

import type { CompetencyCatalogItem, CompetencyCondition } from "../competencies.types";
import type { LucideIcon } from "lucide-react";

export const CONDITION_KIND_ICONS: Record<CompetencyCondition["kind"], LucideIcon> = {
  course: BookOpen,
  observation: Eye,
  document: FileText,
};

export const UNCATEGORIZED_FILTER = "none";

/** Largest page the API accepts, so most catalogues show every category in one piece. */
export const CATALOG_PAGE_SIZE = 100;

export type CompetencyCategoryGroup = {
  categoryId: string | null;
  categoryName: string | null;
  competencies: CompetencyCatalogItem[];
};

/** Groups a catalogue page by category in name order, with uncategorized competencies last. */
export function groupCompetenciesByCategory(
  competencies: CompetencyCatalogItem[],
  language: string,
): CompetencyCategoryGroup[] {
  const groups = new Map<string | null, CompetencyCategoryGroup>();
  for (const competency of competencies) {
    const { categoryId, categoryName } = competency;
    const group = groups.get(categoryId) ?? { categoryId, categoryName, competencies: [] };
    group.categoryName ??= categoryName;
    group.competencies.push(competency);
    groups.set(categoryId, group);
  }

  return [...groups.values()].sort((left, right) => {
    if (left.categoryId === null) return 1;
    if (right.categoryId === null) return -1;
    return (left.categoryName ?? "").localeCompare(right.categoryName ?? "", language);
  });
}
