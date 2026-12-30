import { useTranslation } from "react-i18next";

import { Skeleton } from "~/components/ui/skeleton";

import { LEARNING_OVERVIEW_HANDLES } from "../../../../e2e/data/reports/handles";
import { useLearningOverview } from "../hooks/useLearningOverview";

import { ReportCourseResultsTable } from "./ReportCourseResultsTable";

import type { ReportCourseColumn } from "./ReportCourseResultsTable";
import type { LearningScope } from "../hooks/useLearningOverview";

/** Columns that say least for the scope, left out so the rest fits beside the form. */
const HIDDEN_COLUMNS: Record<LearningScope["type"], ReportCourseColumn[]> = {
  learner: ["enrolled"],
  group: ["averageQuizScore"],
};

type LearningCoursesProps = {
  scope: LearningScope;
  /** Off when the place around it, such as a tab, already names it. */
  hasHeading?: boolean;
};

/** Results per course of one person or group. Hidden without report access. */
export function LearningCourses({ scope, hasHeading = true }: LearningCoursesProps) {
  const { t } = useTranslation();
  const { canReadReports, report, isLoading, isFetching } = useLearningOverview(scope);

  if (!canReadReports) return null;
  if (isLoading) return <Skeleton className="h-80 w-full rounded-mds-card" />;
  if (!report) return null;

  return (
    <section className="flex flex-col gap-mds-12" data-testid={LEARNING_OVERVIEW_HANDLES.COURSES}>
      {hasHeading && (
        <h2 className="text-base font-bold text-mds-text">{t("learningOverview.courses")}</h2>
      )}
      <ReportCourseResultsTable
        courses={report.breakdowns.courses}
        isFetching={isFetching}
        hiddenColumns={HIDDEN_COLUMNS[scope.type]}
      />
    </section>
  );
}
