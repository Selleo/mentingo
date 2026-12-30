import { useId } from "react";
import { useTranslation } from "react-i18next";

import { useCompetencyCategories } from "~/api/queries/useCompetencyCategories";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";

import { CompetencyCatalogCard } from "./CompetencyCatalogCard";

import type { CompetencyCatalogItem } from "../competencies.types";
import type { CompetencyCategoryGroup } from "../utils/competenciesCatalog.utils";

type CompetencyCategorySectionProps = {
  group: CompetencyCategoryGroup;
  onEdit: (competency: CompetencyCatalogItem) => void;
};

function DraftCategoryName({ id }: { id: string }) {
  const { data } = useCompetencyCategories({ ids: [id], page: 1, perPage: 1 });
  return data?.data.find((category) => category.id === id)?.name ?? "–";
}

export function CompetencyCategorySection({ group, onEdit }: CompetencyCategorySectionProps) {
  const { t } = useTranslation();
  const session = useLiveCreator();
  const titleId = useId();
  const { categoryId, categoryName, competencies } = group;
  // A draft can point at a saved category that is not part of the draft, so its name is looked up.
  const hasDraftCategory = Boolean(session && categoryId && !categoryName);

  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-mds-16">
      <h2 id={titleId} className="h6 text-mds-text">
        {hasDraftCategory && categoryId ? (
          <DraftCategoryName id={categoryId} />
        ) : (
          (categoryName ?? t("competencies.categories.none"))
        )}
      </h2>
      <div className="grid gap-mds-16 lg:grid-cols-2">
        {competencies.map((competency) => (
          <CompetencyCatalogCard key={competency.id} competency={competency} onEdit={onEdit} />
        ))}
      </div>
    </section>
  );
}
