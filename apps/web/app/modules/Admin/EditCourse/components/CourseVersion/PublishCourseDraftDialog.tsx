import { COURSE_VERSION_CHANGE_KINDS, LESSON_VERSION_CHANGE_STATUSES } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { usePublishCourseDraft } from "~/api/mutations/admin/usePublishCourseDraft";
import { usePublishCourseDraftWording } from "~/api/mutations/admin/usePublishCourseDraftWording";
import { useCourseDraftChanges } from "~/api/queries/admin/useCourseDraftChanges";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "~/components/ui/dialog";
import { formatCourseVersion } from "~/utils/formatCourseVersion";

import { COURSE_VERSION_HANDLES } from "../../../../../../e2e/data/courses/handles";

import type { LessonVersionChangeStatus } from "@repo/shared";

type PublishCourseDraftDialogProps = {
  courseId: string;
  currentVersion: { major: number; minor: number };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPublished?: (publication: { isNewVersion: boolean }) => void;
};

/** Lessons whose content did not change are left out of the list, even when they moved. */
const UNLISTED_LESSON_STATUSES: readonly LessonVersionChangeStatus[] = [
  LESSON_VERSION_CHANGE_STATUSES.IDENTICAL,
  LESSON_VERSION_CHANGE_STATUSES.MOVED,
];

const LESSON_STATUS_BADGE_VARIANTS = {
  [LESSON_VERSION_CHANGE_STATUSES.ADDED]: "success",
  [LESSON_VERSION_CHANGE_STATUSES.REMOVED]: "destructive",
  [LESSON_VERSION_CHANGE_STATUSES.STRUCTURAL]: "secondaryWithOutline",
  [LESSON_VERSION_CHANGE_STATUSES.WORDING]: "outline",
  [LESSON_VERSION_CHANGE_STATUSES.IDENTICAL]: "outline",
  [LESSON_VERSION_CHANGE_STATUSES.MOVED]: "outline",
} as const satisfies Record<LessonVersionChangeStatus, string>;

export const PublishCourseDraftDialog = ({
  courseId,
  currentVersion,
  open,
  onOpenChange,
  onPublished,
}: PublishCourseDraftDialogProps) => {
  const { t } = useTranslation();
  const {
    data: changes,
    isFetching: isComparingDraft,
    isError: hasComparisonFailed,
  } = useCourseDraftChanges(courseId, open);
  const { mutateAsync: publishDraft, isPending: isPublishPending } = usePublishCourseDraft(() =>
    onPublished?.({ isNewVersion: true }),
  );
  const { mutateAsync: publishDraftWording, isPending: isWordingPending } =
    usePublishCourseDraftWording(() => onPublished?.({ isNewVersion: false }));

  const isPending = isPublishPending || isWordingPending;
  const nextMajorVersion = formatCourseVersion({ major: currentVersion.major + 1, minor: 0 });
  const nextMinorVersion = formatCourseVersion({
    major: currentVersion.major,
    minor: currentVersion.minor + 1,
  });
  const changedLessons = (changes?.lessons ?? []).filter(
    (lesson) => !UNLISTED_LESSON_STATUSES.includes(lesson.status),
  );
  const lessonsToRedoCount = (changes?.lessons ?? []).filter(
    (lesson) => lesson.redoRequiredOnSwitch,
  ).length;

  const closeDialog = () => onOpenChange(false);

  const handlePublishNewVersion = async () => {
    await publishDraft(courseId);
    closeDialog();
  };

  const handlePublishWording = async () => {
    await publishDraftWording(courseId);
    closeDialog();
  };

  const localesNeedNewVersion =
    Boolean(changes?.localesChanged) && changes?.kind !== COURSE_VERSION_CHANGE_KINDS.STRUCTURAL;
  const canPublishNewVersion = Boolean(
    changes && (changes.kind !== COURSE_VERSION_CHANGE_KINDS.NONE || changes.localesChanged),
  );

  const summary = match({ kind: changes?.kind, localesNeedNewVersion })
    .with({ localesNeedNewVersion: true }, () =>
      t("courseVersion.publishDialog.localesSummary", { version: nextMajorVersion }),
    )
    .with({ kind: COURSE_VERSION_CHANGE_KINDS.STRUCTURAL }, () =>
      t("courseVersion.publishDialog.structuralSummary", { version: nextMajorVersion }),
    )
    .with({ kind: COURSE_VERSION_CHANGE_KINDS.WORDING }, () =>
      t("courseVersion.publishDialog.wordingSummary", {
        count: changes?.wordingChangeCount ?? 0,
        version: nextMinorVersion,
      }),
    )
    .with({ kind: COURSE_VERSION_CHANGE_KINDS.NONE }, () =>
      t("courseVersion.publishDialog.noChangesSummary"),
    )
    .otherwise(() => null);

  const description = match({ isComparingDraft, hasComparisonFailed })
    .with({ isComparingDraft: true }, () => t("courseVersion.publishDialog.loadingChanges"))
    .with({ hasComparisonFailed: true }, () => t("courseVersion.publishDialog.changesFailed"))
    .otherwise(() => summary);

  const getLessonStatusLabel = (status: LessonVersionChangeStatus) =>
    t(`courseVersion.publishDialog.lessonStatus.${status}`);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => (isOpen ? onOpenChange(true) : closeDialog())}>
      <DialogContent data-testid={COURSE_VERSION_HANDLES.PUBLISH_DIALOG} className="max-w-2xl">
        <DialogTitle>{t("courseVersion.publishDialog.title")}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>

        {changes?.chaptersChanged && (
          <p className="body-sm text-neutral-700">
            {t("courseVersion.publishDialog.chaptersChanged")}
          </p>
        )}

        {changedLessons.length > 0 && (
          <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
            {changedLessons.map((lesson) => (
              <li key={lesson.lineageId} className="flex items-center justify-between gap-2">
                <span className="body-sm min-w-0 break-words text-neutral-900">
                  {lesson.title ?? t("courseVersion.publishDialog.untitledLesson")}
                </span>
                <Badge variant={LESSON_STATUS_BADGE_VARIANTS[lesson.status]} className="shrink-0">
                  {getLessonStatusLabel(lesson.status)}
                </Badge>
              </li>
            ))}
          </ul>
        )}

        {changes?.kind === COURSE_VERSION_CHANGE_KINDS.STRUCTURAL && lessonsToRedoCount > 0 && (
          <p className="body-sm text-neutral-700">
            {t("courseVersion.publishDialog.lessonsToRedo", { count: lessonsToRedoCount })}
          </p>
        )}

        <DialogFooter className="gap-2 sm:flex-wrap sm:space-x-0">
          <Button variant="outline" onClick={closeDialog} disabled={isPending}>
            {t("common.button.cancel")}
          </Button>
          {changes?.kind === COURSE_VERSION_CHANGE_KINDS.WORDING && !localesNeedNewVersion && (
            <Button
              data-testid={COURSE_VERSION_HANDLES.PUBLISH_WORDING_BUTTON}
              variant="outline"
              onClick={handlePublishWording}
              disabled={isPending || isComparingDraft}
            >
              {t("courseVersion.publishDialog.publishWording", { version: nextMinorVersion })}
            </Button>
          )}
          <Button
            data-testid={COURSE_VERSION_HANDLES.PUBLISH_NEW_VERSION_BUTTON}
            onClick={handlePublishNewVersion}
            disabled={isPending || isComparingDraft || !canPublishNewVersion}
          >
            {t("courseVersion.publishDialog.publishNewVersion", { version: nextMajorVersion })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
