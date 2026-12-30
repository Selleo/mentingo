import { format } from "date-fns";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useLearnerCourseVersionHistory } from "~/api/queries/admin/useLearnerCourseVersionHistory";
import { Badge } from "~/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "~/components/ui/dialog";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { COURSE_STATISTICS_HANDLES } from "../../../../../../e2e/data/statistics/handles";

import type { GetLearnerCourseVersionHistoryResponse } from "~/api/generated-api";

type LearnerCourseRun = GetLearnerCourseVersionHistoryResponse["data"]["runs"][number];

type LearnerVersionHistoryDialogProps = {
  courseId: string;
  learner: { studentId: string; studentName: string } | null;
  onClose: () => void;
};

const formatDate = (date: string) => format(new Date(date), "MMM dd, yyyy");

/** Every run a learner made through the course's versions, with the lessons done in each. */
export const LearnerVersionHistoryDialog = ({
  courseId,
  learner,
  onClose,
}: LearnerVersionHistoryDialogProps) => {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const { data: history, isLoading } = useLearnerCourseVersionHistory({
    courseId,
    studentId: learner?.studentId ?? "",
    language,
    enabled: Boolean(learner),
  });

  const getRunStatus = (run: LearnerCourseRun) =>
    match(run)
      .when(
        (candidate) => candidate.completedBeforeVersioning,
        () => t("courseVersion.history.completedBeforeVersioning"),
      )
      .when(
        (candidate) => Boolean(candidate.completedAt),
        (candidate) =>
          t("courseVersion.history.completedOn", {
            date: formatDate(candidate.completedAt ?? ""),
          }),
      )
      .when(
        (candidate) => candidate.closeReason === "switched_version",
        () => t("courseVersion.history.switchedAway"),
      )
      .when(
        (candidate) => candidate.closeReason === "replaced_by_repetition",
        () => t("courseVersion.history.replacedByRepetition"),
      )
      .otherwise(() => t("courseVersion.history.inProgress"));

  return (
    <Dialog open={Boolean(learner)} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        data-testid={COURSE_STATISTICS_HANDLES.VERSION_HISTORY_DIALOG}
        className="max-h-[85vh] max-w-2xl overflow-y-auto"
      >
        <DialogTitle>
          {t("courseVersion.history.title", { name: learner?.studentName ?? "" })}
        </DialogTitle>
        <DialogDescription>{t("courseVersion.history.description")}</DialogDescription>

        {isLoading && <p className="body-sm text-neutral-700">{t("common.button.loading")}</p>}

        {!isLoading && !history?.runs.length && (
          <p className="body-sm text-neutral-700">{t("courseVersion.history.empty")}</p>
        )}

        <ol className="flex flex-col gap-4">
          {history?.runs.map((run) => (
            <li
              key={run.runId}
              data-testid={COURSE_STATISTICS_HANDLES.versionHistoryRun(run.runId)}
              className="flex flex-col gap-2 rounded-lg border border-neutral-200 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="secondaryWithOutline" fontWeight="bold">
                    {t("courseVersion.history.version", { version: run.versionNumber })}
                  </Badge>
                  {run.kind === "repetition" && (
                    <Badge variant="outline">{t("courseVersion.history.repetition")}</Badge>
                  )}
                </div>
                <span className="body-sm text-neutral-700">{getRunStatus(run)}</span>
              </div>
              <p className="details text-neutral-600">
                {t("courseVersion.history.startedOn", { date: formatDate(run.startedAt) })}
              </p>
              {run.lessons.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {run.lessons.map((lesson) => (
                    <li
                      key={lesson.lessonId}
                      className="flex items-center justify-between gap-2 body-sm"
                    >
                      <span className="truncate text-neutral-900">
                        {lesson.title ?? t("courseVersion.publishDialog.untitledLesson")}
                      </span>
                      <span className="whitespace-nowrap text-neutral-700">
                        {lesson.quizScore !== null &&
                          t("courseVersion.history.quizScore", { score: lesson.quizScore })}{" "}
                        {lesson.completedAt
                          ? formatDate(lesson.completedAt)
                          : t("courseVersion.history.notCompleted")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
};
