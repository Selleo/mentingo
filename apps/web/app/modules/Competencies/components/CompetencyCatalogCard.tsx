import { useTranslation } from "react-i18next";

import { StatusBadge } from "~/components/ui/status-badge";
import { cn } from "~/lib/utils";
import { CreatorChanges, CreatorDiffText } from "~/modules/LiveCreators/CreatorChanges";
import { CreatorItemBadge } from "~/modules/LiveCreators/CreatorItemBadge";
import { CreatorItemControls } from "~/modules/LiveCreators/CreatorItemControls";
import { CreatorRecordEntry } from "~/modules/LiveCreators/CreatorRecordEntry";
import { useCreatorDiff } from "~/modules/LiveCreators/useCreatorDiff";
import { creatorItemClassName, useCreatorItem } from "~/modules/LiveCreators/useCreatorItem";

import { COMPETENCIES_HANDLES } from "../../../../e2e/data/competencies/handles";
import { CONDITION_KIND_ICONS } from "../utils/competenciesCatalog.utils";

import type { CompetencyCatalogItem } from "../competencies.types";

type CompetencyCatalogCardProps = {
  competency: CompetencyCatalogItem;
  canEditWithAi?: boolean;
  onEdit: (competency: CompetencyCatalogItem) => void;
};

/** One competency with its levels and what confirms each of them. The whole card opens the editor. */
export function CompetencyCatalogCard({
  competency,
  canEditWithAi = false,
  onEdit,
}: CompetencyCatalogCardProps) {
  const { t } = useTranslation();
  const { id, name, description, levels, trackCount } = competency;
  const { ref, active, highlighted, status } = useCreatorItem<HTMLElement>(id);
  const isRemoved = status === "removed";
  const { row, rowsExcept } = useCreatorDiff(id);

  const shownKeys = [
    "name",
    "description",
    ...levels.flatMap((level) => [
      `level:${level.id}`,
      ...level.conditions.map((condition) => `condition:${level.id}:${condition.id}`),
    ]),
  ];

  return (
    <article
      ref={ref}
      className={cn(
        "group/ai relative flex min-w-0 flex-col gap-mds-16 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24 transition-colors focus-within:border-primary-700 hover:border-primary-300",
        { "border-dashed bg-mds-bg-page": isRemoved },
        creatorItemClassName({ active, highlighted }),
      )}
    >
      <header className="flex flex-col gap-mds-4">
        <CreatorItemBadge
          id={id}
          label={name}
          kind="competency"
          className="relative z-10 mb-mds-4"
        />
        <div className="flex items-start justify-between gap-mds-8">
          <h3 className="body-base-md min-w-0 text-mds-text">
            <button
              type="button"
              data-testid={COMPETENCIES_HANDLES.CATALOG_CARD(id)}
              aria-label={name}
              className={cn(
                "break-words text-left after:absolute after:inset-0 after:rounded-mds-card focus-visible:outline-none",
                { "text-mds-text-muted line-through": isRemoved },
              )}
              disabled={isRemoved}
              onClick={() => onEdit(competency)}
            >
              <CreatorDiffText row={row("name")}>{name}</CreatorDiffText>
            </button>
          </h3>
          {/* Raised over the card's own click area, which opens the editor. */}
          <CreatorItemControls
            id={id}
            label={name}
            kind="competency"
            className="relative -my-mds-4"
          />
          {canEditWithAi && (
            <CreatorRecordEntry
              domain="competencies"
              kind="competency"
              id={id}
              label={name}
              className="relative -my-mds-4"
            />
          )}
        </div>
        {(description || row("description")) && (
          <p
            className={cn("body-sm text-mds-text-muted", {
              "line-clamp-2": !row("description"),
            })}
          >
            <CreatorDiffText row={row("description")}>{description}</CreatorDiffText>
          </p>
        )}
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
                <p className="body-sm-md leading-6 text-mds-text">
                  <CreatorDiffText row={row(`level:${level.id}`)}>{level.name}</CreatorDiffText>
                </p>
                {level.conditions.map((condition) => {
                  const Icon = CONDITION_KIND_ICONS[condition.kind];
                  return (
                    <div key={condition.id} className="flex min-w-0 gap-mds-8">
                      <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary-700" />
                      <p className="body-sm min-w-0 break-words text-mds-text-body">
                        <span className="font-medium text-mds-text">
                          {t(`competencies.kind.${condition.kind}`)}:
                        </span>{" "}
                        <CreatorDiffText row={row(`condition:${level.id}:${condition.id}`)}>
                          {condition.description}
                        </CreatorDiffText>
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
      <CreatorChanges rows={rowsExcept(shownKeys)} />
      <p className="details mt-auto text-mds-text-muted">
        {t("competencies.setupSection.tracksTitle")}: {trackCount}
      </p>
    </article>
  );
}
