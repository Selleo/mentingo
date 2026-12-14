import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useDiscardCourseDraft } from "~/api/mutations/admin/useDiscardCourseDraft";
import { useForceCourseVersionSwitch } from "~/api/mutations/admin/useForceCourseVersionSwitch";
import { useCourseVersionOverview } from "~/api/queries/admin/useCourseVersionOverview";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import { formatCourseVersion } from "~/utils/formatCourseVersion";

import { COURSE_VERSION_HANDLES } from "../../../../../../e2e/data/courses/handles";

import { CourseVersionSelect } from "./CourseVersionSelect";
import { PublishCourseDraftDialog } from "./PublishCourseDraftDialog";

type CourseVersionBarProps = {
  courseId: string;
};

/**
 * Shows the course's current version and lets editors publish or discard its draft. A draft stays
 * manageable after versioning is turned off, so it is never left without a way out.
 */
export const CourseVersionBar = ({ courseId }: CourseVersionBarProps) => {
  const { t } = useTranslation();
  const [isPublishDialogOpen, setIsPublishDialogOpen] = useState(false);
  const [isDiscardDialogOpen, setIsDiscardDialogOpen] = useState(false);
  const { data: overview } = useCourseVersionOverview(courseId);
  const { mutate: discardDraft, isPending: isDiscardPending } = useDiscardCourseDraft();
  const { mutateAsync: forceSwitch, isPending: isForceSwitchPending } =
    useForceCourseVersionSwitch();

  if (!overview || (!overview.versioningEnabled && !overview.draft)) return null;

  const currentVersion = formatCourseVersion(overview.currentVersion);
  const canForceSwitch = !overview.draft && overview.currentVersion.major > 1;

  const handleDiscardDraft = () =>
    discardDraft(courseId, { onSuccess: () => setIsDiscardDialogOpen(false) });

  return (
    <div data-testid={COURSE_VERSION_HANDLES.BAR} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CourseVersionSelect courseId={courseId} hasDraft={Boolean(overview.draft)} />
          <Badge
            data-testid={COURSE_VERSION_HANDLES.CURRENT_VERSION}
            variant="secondaryWithOutline"
            fontWeight="bold"
          >
            {t("courseVersion.bar.currentVersion", { version: currentVersion })}
          </Badge>
          {overview.draft && (
            <Badge variant="outline" fontWeight="bold">
              {t("courseVersion.bar.draftBadge")}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canForceSwitch && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  data-testid={COURSE_VERSION_HANDLES.FORCE_SWITCH_BUTTON}
                  variant="outline"
                  disabled={isForceSwitchPending}
                >
                  {t("courseVersion.bar.forceSwitch")}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("courseVersion.forceSwitchDialog.title")}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t("courseVersion.forceSwitchDialog.description", { version: currentVersion })}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("common.button.cancel")}</AlertDialogCancel>
                  <AlertDialogAction
                    data-testid={COURSE_VERSION_HANDLES.FORCE_SWITCH_CONFIRM_BUTTON}
                    onClick={() => forceSwitch({ courseId })}
                  >
                    {t("courseVersion.forceSwitchDialog.confirm")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}

          {overview.draft && (
            <>
              <Dialog open={isDiscardDialogOpen} onOpenChange={setIsDiscardDialogOpen}>
                <DialogTrigger asChild>
                  <Button
                    data-testid={COURSE_VERSION_HANDLES.DISCARD_DRAFT_BUTTON}
                    variant="outline"
                    disabled={isDiscardPending}
                  >
                    {t("courseVersion.bar.discardDraft")}
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>{t("courseVersion.discardDialog.title")}</DialogTitle>
                    <DialogDescription>
                      {t("courseVersion.discardDialog.description")}
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter className="gap-2">
                    <DialogClose asChild>
                      <Button variant="outline" disabled={isDiscardPending}>
                        {t("common.button.cancel")}
                      </Button>
                    </DialogClose>
                    <Button
                      data-testid={COURSE_VERSION_HANDLES.DISCARD_DRAFT_CONFIRM_BUTTON}
                      variant="destructive"
                      disabled={isDiscardPending}
                      onClick={handleDiscardDraft}
                    >
                      {t("courseVersion.discardDialog.confirm")}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <Button
                data-testid={COURSE_VERSION_HANDLES.PUBLISH_BUTTON}
                onClick={() => setIsPublishDialogOpen(true)}
              >
                {t("courseVersion.bar.publish")}
              </Button>
            </>
          )}
        </div>
      </div>

      <PublishCourseDraftDialog
        courseId={courseId}
        currentVersion={overview.currentVersion}
        open={isPublishDialogOpen}
        onOpenChange={setIsPublishDialogOpen}
      />
    </div>
  );
};
