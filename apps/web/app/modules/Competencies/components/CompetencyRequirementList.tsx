import { Check, Target } from "lucide-react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import {
  getSegmentedControlItemClassName,
  SegmentedControlCount,
  segmentedControlClassName,
} from "~/components/ui/segmented-control";
import { StatusBadge } from "~/components/ui/status-badge";
import { cn } from "~/lib/utils";

import { COMPETENCIES_HANDLES } from "../../../../e2e/data/competencies/handles";
import {
  REQUIREMENT_FILTERS,
  REQUIREMENT_FILTER_VALUES,
  getRequirementState,
  matchesRequirementFilter,
} from "../utils/competencySubject.utils";

import { CompetencyExpiryDetails } from "./CompetencyExpiryDetails";

import type { CompetencySubjectModel } from "../hooks/competencies-hook-models.types";
import type { RequirementState } from "../utils/competencySubject.utils";

type CompetencyRequirementListProps = Pick<
  CompetencySubjectModel,
  | "setSelectedId"
  | "requirementFilter"
  | "setRequirementFilter"
  | "requirementRows"
  | "visibleRequirementRows"
  | "workspace"
>;

function RequirementBadge({ state }: { state: RequirementState }) {
  const { t } = useTranslation();
  return match(state)
    .with(REQUIREMENT_FILTER_VALUES.MET, () => (
      <StatusBadge variant="positive" hasDot>
        {t("competencies.met")}
      </StatusBadge>
    ))
    .with(REQUIREMENT_FILTER_VALUES.EXPIRING, () => (
      <StatusBadge variant="warning" hasDot>
        {t("competencies.expiring")}
      </StatusBadge>
    ))
    .with(REQUIREMENT_FILTER_VALUES.MISSING, () => (
      <StatusBadge variant="danger" hasDot>
        {t("competencies.missing")}
      </StatusBadge>
    ))
    .exhaustive();
}

/** Competencies required by the person's profiles, with the level they have and the one they need. */
export function CompetencyRequirementList({
  setSelectedId,
  requirementFilter,
  setRequirementFilter,
  requirementRows,
  visibleRequirementRows,
  workspace,
}: CompetencyRequirementListProps) {
  const { t } = useTranslation();

  return (
    <section
      aria-label={t("competencies.employee.requirementsTitle")}
      className="flex min-w-0 flex-col gap-mds-16"
    >
      <div
        role="radiogroup"
        aria-label={t("competencies.tableStatus")}
        className={cn(segmentedControlClassName, "self-start")}
      >
        {REQUIREMENT_FILTERS.map((filter) => {
          const isActive = requirementFilter === filter;
          return (
            <button
              key={filter}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => setRequirementFilter(filter)}
              className={getSegmentedControlItemClassName(isActive)}
            >
              {t(`competencies.employee.filters.${filter}`)}
              <SegmentedControlCount>
                {requirementRows.filter((row) => matchesRequirementFilter(row, filter)).length}
              </SegmentedControlCount>
            </button>
          );
        })}
      </div>
      {visibleRequirementRows.length > 0 ? (
        <ul className="divide-y divide-mds-border overflow-hidden rounded-mds-card border border-mds-border bg-mds-bg-surface">
          {visibleRequirementRows.map((row) => {
            const { definition, standing, currentIndex, requiredIndex } = row;
            const state = getRequirementState(row);
            const isMissing = state === REQUIREMENT_FILTER_VALUES.MISSING;
            const RowIcon = isMissing ? Target : Check;
            const currentLevelName =
              definition.levels[currentIndex]?.name ?? t("competencies.noLevel");
            return (
              <li
                key={definition.id}
                data-testid={COMPETENCIES_HANDLES.ROW(definition.id)}
                className="relative flex flex-wrap items-center gap-x-mds-16 gap-y-mds-12 px-mds-16 py-mds-16 transition-colors focus-within:bg-mds-bg-page hover:bg-mds-bg-page sm:flex-nowrap sm:px-mds-24"
              >
                <span
                  aria-hidden
                  className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", {
                    "bg-mds-bg-subtle text-mds-text-muted": isMissing,
                    "bg-primary-100 text-primary-700": !isMissing,
                  })}
                >
                  <RowIcon className="size-5" />
                </span>
                <div className="min-w-0 flex-1 basis-1/2">
                  <button
                    type="button"
                    className="body-sm-md break-words text-left text-mds-text after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[color:var(--mds-color-focus-outline)]"
                    aria-label={`${t("competencies.viewDetails")}: ${definition.name}`}
                    onClick={() => setSelectedId(definition.id)}
                  >
                    {definition.name}
                  </button>
                  <p className="details break-words text-mds-text-muted">
                    {t("competencies.levelStanding", {
                      current: currentLevelName,
                      required: definition.levels[requiredIndex]?.name,
                    })}
                  </p>
                  {standing.expiring && (
                    <CompetencyExpiryDetails
                      definition={definition}
                      standing={standing}
                      asOf={workspace.asOf}
                      warningDays={workspace.warningDays}
                    />
                  )}
                </div>
                <div className="flex w-full shrink-0 items-center justify-between gap-mds-16 pl-14 sm:w-auto sm:pl-0">
                  <div aria-hidden className="flex items-center gap-mds-8">
                    {definition.levels.map((level, index) => (
                      <span
                        key={level.id}
                        className={cn("size-3 rounded-full", {
                          "bg-primary-700": index <= currentIndex,
                          "bg-neutral-200": index > currentIndex,
                          "ring-1 ring-mds-text ring-offset-2": index === requiredIndex,
                        })}
                      />
                    ))}
                  </div>
                  <RequirementBadge state={state} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="body-sm rounded-mds-card border border-mds-border bg-mds-bg-surface px-mds-24 py-mds-40 text-center text-mds-text-muted">
          {t("competencies.employee.noRequirementsInFilter")}
        </p>
      )}
    </section>
  );
}
