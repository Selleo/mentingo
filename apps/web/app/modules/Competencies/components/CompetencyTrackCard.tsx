import { Milestone, Users } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { CreatorCursor } from "~/modules/LiveCreators/CreatorCursor";

import { COMPETENCIES_HANDLES } from "../../../../e2e/data/competencies/handles";

import type { CompetencyCatalogItem, CompetencyTrackItem } from "../competencies.types";

type CompetencyTrackCardProps = {
  track: CompetencyTrackItem;
  competencies: Map<string, CompetencyCatalogItem>;
  onEdit: (track: CompetencyTrackItem) => void;
  onAssignPeople?: (track: CompetencyTrackItem) => void;
};

/** One competency profile with the level it requires in each competency. The card opens the editor. */
export function CompetencyTrackCard({
  track,
  competencies,
  onEdit,
  onAssignPeople,
}: CompetencyTrackCardProps) {
  const { t } = useTranslation();
  const { id, name, description, requirements, assignedPeopleCount } = track;

  return (
    <article className="relative flex min-w-0 flex-col gap-mds-16 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24 transition-colors focus-within:border-primary-700 hover:border-primary-300">
      <header className="flex flex-col gap-mds-8">
        <h2 className="body-base-md text-mds-text">
          <button
            type="button"
            data-testid={COMPETENCIES_HANDLES.TRACK_CARD(id)}
            className="break-words text-left after:absolute after:inset-0 after:rounded-mds-card focus-visible:outline-none"
            onClick={() => onEdit(track)}
          >
            {name}
          </button>
          <CreatorCursor itemId={id} />
        </h2>
        <div className="body-sm flex flex-wrap gap-x-mds-16 gap-y-mds-4 text-mds-text-muted">
          <span className="inline-flex items-center gap-mds-4">
            <Users aria-hidden className="size-4 shrink-0" />
            {t("competencies.peopleCount", { count: assignedPeopleCount })}
          </span>
          <span className="inline-flex items-center gap-mds-4">
            <Milestone aria-hidden className="size-4 shrink-0" />
            {t("competencies.employee.count", { count: requirements.length })}
          </span>
        </div>
        {description && <p className="body-sm line-clamp-2 text-mds-text-muted">{description}</p>}
      </header>
      {requirements.length > 0 && (
        <ul
          aria-label={t("competencies.requiredCompetencies")}
          className="flex flex-col gap-mds-12"
        >
          {requirements.map(({ competencyId, levelId }) => {
            const competency = competencies.get(competencyId);
            const level = competency?.levels.find((item) => item.id === levelId);
            return (
              <li key={competencyId} className="flex items-center justify-between gap-mds-12">
                <span className="body-sm min-w-0 break-words text-mds-text-body">
                  {competency?.name ?? "–"}
                </span>
                {level && (
                  <span className="details max-w-[50%] shrink-0 rounded-mds-pill bg-mds-bg-subtle px-mds-8 py-mds-4 text-mds-text-body">
                    <span className="sr-only">{t("competencies.requiredLevel")}: </span>
                    {level.name}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {onAssignPeople && (
        <div className="mt-auto border-t border-mds-border pt-mds-16">
          {/* Raised over the card's own click area, which opens the editor. */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="relative gap-mds-8"
            aria-label={`${t("competencies.assignPeople")}: ${name}`}
            data-testid={COMPETENCIES_HANDLES.TRACK_ASSIGN_PEOPLE(id)}
            onClick={() => onAssignPeople(track)}
          >
            <Users aria-hidden className="size-4" />
            {t("competencies.assignPeople")}
          </Button>
        </div>
      )}
    </article>
  );
}
