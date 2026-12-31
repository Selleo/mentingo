import { useId } from "react";
import { useTranslation } from "react-i18next";

import { useCompetencyCategories } from "~/api/queries/useCompetencyCategories";
import { cn } from "~/lib/utils";
import { CreatorDiffText } from "~/modules/LiveCreators/CreatorChanges";
import { CreatorItemBadge } from "~/modules/LiveCreators/CreatorItemBadge";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";
import { useCreatorDiff } from "~/modules/LiveCreators/useCreatorDiff";
import { creatorItemClassName, useCreatorItem } from "~/modules/LiveCreators/useCreatorItem";

import { CompetencyCatalogCard } from "./CompetencyCatalogCard";

import type { CompetencyCatalogItem } from "../competencies.types";
import type { CompetencyCategoryGroup } from "../utils/competenciesCatalog.utils";

type CompetencyCategorySectionProps = {
  group: CompetencyCategoryGroup;
  canEditWithAi?: boolean;
  onEdit: (competency: CompetencyCatalogItem) => void;
};

function DraftCategoryName({ id }: { id: string }) {
  const { data } = useCompetencyCategories({ ids: [id], page: 1, perPage: 1 });
  return data?.data.find((category) => category.id === id)?.name ?? "–";
}

export function CompetencyCategorySection({
  group,
  canEditWithAi,
  onEdit,
}: CompetencyCategorySectionProps) {
  const { t } = useTranslation();
  const session = useLiveCreator();
  const titleId = useId();
  const { categoryId, categoryName, competencies } = group;
  const { ref, active, highlighted } = useCreatorItem<HTMLDivElement>(categoryId ?? undefined);
  const { row } = useCreatorDiff(categoryId ?? undefined);
  // A draft can point at a saved category that is not part of the draft, so its name is looked up.
  const hasDraftCategory = Boolean(session && categoryId && !categoryName);

  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-mds-16">
      <div
        ref={ref}
        className={cn(
          "group/ai flex flex-wrap items-center gap-mds-8 rounded-mds-field border border-transparent",
          creatorItemClassName({ active, highlighted }),
        )}
      >
        <h2 id={titleId} className="h6 text-mds-text">
          {hasDraftCategory && categoryId ? (
            <DraftCategoryName id={categoryId} />
          ) : (
            <CreatorDiffText row={row("name")}>
              {categoryName ?? t("competencies.categories.none")}
            </CreatorDiffText>
          )}
        </h2>
        {categoryId && <CreatorItemBadge id={categoryId} label={categoryName ?? ""} />}
      </div>
      <div className="grid gap-mds-16 lg:grid-cols-2">
        {competencies.map((competency) => (
          <CompetencyCatalogCard
            key={competency.id}
            competency={competency}
            canEditWithAi={canEditWithAi}
            onEdit={onEdit}
          />
        ))}
      </div>
    </section>
  );
}
