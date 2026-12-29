import { useTranslation } from "react-i18next";

import { Progress } from "~/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { getMatrixReadiness, getMatrixStatus } from "../utils/competenciesOverview.utils";

import { CompetenciesPersonAvatar } from "./CompetenciesPersonAvatar";
import { CompetencyMatrixCell } from "./CompetencyMatrixCell";

import type { CompetencyMatrixPage } from "../competencies.types";

const headClassName = "font-sans text-xs normal-case tracking-normal text-mds-text-body";

type CompetenciesMatrixProps = {
  matrix: CompetencyMatrixPage;
  onPersonOpen: (id: string) => void;
};

export function CompetenciesMatrix({ matrix, onPersonOpen }: CompetenciesMatrixProps) {
  const { t, i18n } = useTranslation();
  const definitions = new Map(matrix.competencies.map((item) => [item.id, item]));
  const columns = matrix.track.requirements.flatMap(
    (requirement) => definitions.get(requirement.competencyId) ?? [],
  );

  return (
    <TooltipProvider delayDuration={200}>
      <Table aria-label={t("competencies.overview.matrixTitle")}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col" className={`${headClassName} min-w-56`}>
              {t("competencies.person")}
            </TableHead>
            {columns.map((item) => (
              <TableHead
                scope="col"
                key={item.id}
                className={`${headClassName} min-w-32 py-mds-12 text-center`}
              >
                {item.name}
              </TableHead>
            ))}
            <TableHead scope="col" className={`${headClassName} w-44 min-w-40`}>
              {t("competencies.overview.readiness")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {matrix.data.map(({ person, cells }) => {
            const readiness = getMatrixReadiness(cells);
            return (
              <TableRow key={person.id}>
                <TableCell className="py-mds-12">
                  <button
                    type="button"
                    className="group flex items-center gap-mds-12 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                    onClick={() => onPersonOpen(person.id)}
                  >
                    <CompetenciesPersonAvatar name={person.name} />
                    <span className="flex min-w-0 flex-col">
                      <span className="body-sm-md text-mds-text group-hover:text-primary-700">
                        {person.name}
                      </span>
                      <span className="details text-mds-text-muted">{matrix.track.name}</span>
                    </span>
                  </button>
                </TableCell>
                {columns.map((definition) => {
                  const cell = cells.find((item) => item.competencyId === definition.id);
                  const currentIndex = definition.levels.findIndex(
                    (level) => level.id === cell?.currentLevelId,
                  );
                  const requiredIndex = definition.levels.findIndex(
                    (level) => level.id === cell?.requiredLevelId,
                  );
                  const status = getMatrixStatus(cell);
                  const levels = t("competencies.levelStanding", {
                    current: definition.levels[currentIndex]?.name ?? t("competencies.noLevel"),
                    required: definition.levels[requiredIndex]?.name ?? "–",
                  });
                  const statusLabel = t(`competencies.matrixStatus.${status}`);
                  return (
                    <TableCell key={definition.id} className="py-mds-12 text-center">
                      <Tooltip>
                        <TooltipTrigger
                          type="button"
                          aria-label={`${statusLabel}. ${levels}`}
                          className="rounded-mds-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
                        >
                          <CompetencyMatrixCell
                            status={status}
                            levels={`${currentIndex + 1}/${requiredIndex + 1}`}
                          />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-sm">
                          <p>{statusLabel}</p>
                          <p>{levels}</p>
                          {cell?.metUntil && (
                            <p>
                              {t("competencies.expiresOn", {
                                date: formatLocalizedDate(i18n.language, cell.metUntil),
                              })}
                            </p>
                          )}
                        </TooltipContent>
                      </Tooltip>
                    </TableCell>
                  );
                })}
                <TableCell className="py-mds-12">
                  <div className="flex items-center gap-mds-12">
                    <Progress
                      value={readiness}
                      aria-hidden
                      className="h-1.5 w-16 bg-mds-bg-subtle"
                      indicatorClassName="bg-primary-700"
                    />
                    <span className="body-sm-md text-mds-text">{readiness}%</span>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
          {!matrix.data.length && (
            <TableRow className="hover:bg-transparent">
              <TableCell
                className="py-mds-48 text-center text-mds-text-muted"
                colSpan={columns.length + 2}
              >
                {t("competencies.overview.noMatrixPeople")}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TooltipProvider>
  );
}
