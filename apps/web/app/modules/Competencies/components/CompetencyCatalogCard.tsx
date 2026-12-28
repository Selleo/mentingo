import { useTranslation } from "react-i18next";

import { StatusBadge } from "~/components/ui/status-badge";
import { CreatorCursor } from "~/modules/LiveCreators/CreatorCursor";

import { COMPETENCIES_HANDLES } from "../../../../e2e/data/competencies/handles";
import { CONDITION_KIND_ICONS } from "../utils/competenciesCatalog.utils";

import type { CompetencyCatalogItem } from "../competencies.types";

type CompetencyCatalogCardProps = {
  competency: CompetencyCatalogItem;
  onEdit: (competency: CompetencyCatalogItem) => void;
};

/** One competency with its levels and what confirms each of them. The whole card opens the editor. */
export function CompetencyCatalogCard({ competency, onEdit }: CompetencyCatalogCardProps) {
  const { t } = useTranslation();
  const { id, name, description, levels, trackCount } = competency;

  return (
    <article className="relative flex min-w-0 flex-col gap-mds-16 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24 transition-colors focus-within:border-primary-700 hover:border-primary-300">
      <header className="flex flex-col gap-mds-4">
        <h3 className="body-base-md text-mds-text">
          <button
            type="button"
            data-testid={COMPETENCIES_HANDLES.CATALOG_CARD(id)}
            className="break-words text-left after:absolute after:inset-0 after:rounded-mds-card focus-visible:outline-none"
            onClick={() => onEdit(competency)}
          >
            {name}
          </button>
          <CreatorCursor itemId={id} />
        </h3>
        {description && <p className="body-sm line-clamp-2 text-mds-text-muted">{description}</p>}
      </header>
      {levels.length > 0 ? (
        <ol className="flex flex-col gap-mds-8">
          {levels.map((level, index) => (
            <li
              key={level.id}
              className="flex gap-mds-12 rounded-mds-field border border-mds-border p-mds-12"
            >
              <span
                aria-hidden
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700"
              >
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-col gap-mds-8">
                <p className="body-sm-md leading-6 text-mds-text">{level.name}</p>
                {level.conditions.map((condition) => {
                  const Icon = CONDITION_KIND_ICONS[condition.kind];
                  return (
                    <div key={condition.id} className="flex min-w-0 gap-mds-8">
                      <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary-700" />
                      <p className="body-sm min-w-0 break-words text-mds-text-body">
                        <span className="font-medium text-mds-text">
                          {t(`competencies.kind.${condition.kind}`)}:
                        </span>{" "}
                        {condition.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <StatusBadge variant="warning" hasDot>
          {t("competencies.notConfigured")}
        </StatusBadge>
      )}
      <p className="details mt-auto text-mds-text-muted">
        {t("competencies.setupSection.tracksTitle")}: {trackCount}
      </p>
    </article>
  );
}
