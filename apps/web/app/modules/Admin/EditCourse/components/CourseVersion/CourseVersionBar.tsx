import { PERMISSIONS } from "@repo/shared";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { useDiscardCourseDraft } from "~/api/mutations/admin/useDiscardCourseDraft";
import { useForceCourseVersionSwitch } from "~/api/mutations/admin/useForceCourseVersionSwitch";
import { useCourseVersionOverview } from "~/api/queries/admin/useCourseVersionOverview";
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
import { usePermissions } from "~/hooks/usePermissions";
import { formatCourseVersion } from "~/utils/formatCourseVersion";

import { COURSE_VERSION_HANDLES } from "../../../../../../e2e/data/courses/handles";

import { CourseVersionSelect } from "./CourseVersionSelect";
import { PublishCourseDraftDialog } from "./PublishCourseDraftDialog";

type CourseVersionBarProps = {
  courseId: string;
  /** Blocks publishing and discarding, e.g. while a form has unsaved changes. */
  disabled?: boolean;
  /** Runs before the publish dialog compares the draft; publishing stops when it resolves to false. */
  onBeforePublish?: () => Promise<boolean>;
  onBeforeDiscard?: () => Promise<unknown>;
  onPublished?: (publication: { isNewVersion: boolean }) => void;
  onDiscarded?: () => void;
  /** Shown before the version actions. */
  actions?: ReactNode;
};

/** Lets editors pick a version of the course and publish or discard its draft. */
export const CourseVersionBar = ({
  courseId,
  disabled = false,
  onBeforePublish,
  onBeforeDiscard,
  onPublished,
  onDiscarded,
  actions,
}: CourseVersionBarProps) => {
  const { t } = useTranslation();
  const [isPublishDialogOpen, setIsPublishDialogOpen] = useState(false);
  const [isDiscardDialogOpen, setIsDiscardDialogOpen] = useState(false);
  const [isForceSwitchDialogOpen, setIsForceSwitchDialogOpen] = useState(false);
  const { data: overview } = useCourseVersionOverview(courseId);
  const { mutate: discardDraft, isPending: isDiscardPending } = useDiscardCourseDraft(onDiscarded);
  const { mutate: forceSwitch, isPending: isForceSwitchPending } = useForceCourseVersionSwitch();
  const { hasAccess: canMoveLearners } = usePermissions({ all: [PERMISSIONS.COURSE_UPDATE] });

  if (!overview) return null;

  const currentVersion = formatCourseVersion(overview.currentVersion);
  const canForceSwitch = canMoveLearners && !overview.draft && overview.currentVersion.major > 1;

  const handleDiscardDraft = async () => {
    await onBeforeDiscard?.();
    discardDraft(courseId, { onSuccess: () => setIsDiscardDialogOpen(false) });
  };

  const openPublishDialog = async () => {
    if (onBeforePublish && !(await onBeforePublish())) return;
    setIsPublishDialogOpen(true);
  };

  const handleForceSwitch = () =>
    forceSwitch({ courseId }, { onSuccess: () => setIsForceSwitchDialogOpen(false) });

  return (
    <div data-testid={COURSE_VERSION_HANDLES.BAR} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CourseVersionSelect courseId={courseId} hasDraft={Boolean(overview.draft)} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {canForceSwitch && (
            <Dialog open={isForceSwitchDialogOpen} onOpenChange={setIsForceSwitchDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  data-testid={COURSE_VERSION_HANDLES.FORCE_SWITCH_BUTTON}
                  variant="outline"
                  disabled={isForceSwitchPending}
                >
                  {t("courseVersion.bar.forceSwitch")}
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>{t("courseVersion.forceSwitchDialog.title")}</DialogTitle>
                  <DialogDescription>
                    {t("courseVersion.forceSwitchDialog.description", { version: currentVersion })}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter className="gap-2">
                  <DialogClose asChild>
                    <Button variant="outline" disabled={isForceSwitchPending}>
                      {t("common.button.cancel")}
                    </Button>
                  </DialogClose>
                  <Button
                    data-testid={COURSE_VERSION_HANDLES.FORCE_SWITCH_CONFIRM_BUTTON}
                    disabled={isForceSwitchPending}
                    onClick={handleForceSwitch}
                  >
                    {t("courseVersion.forceSwitchDialog.confirm")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}

          {overview.draft && (
            <>
              <Dialog open={isDiscardDialogOpen} onOpenChange={setIsDiscardDialogOpen}>
                <DialogTrigger asChild>
                  <Button
                    data-testid={COURSE_VERSION_HANDLES.DISCARD_DRAFT_BUTTON}
                    variant="outline"
                    disabled={isDiscardPending || disabled}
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
                disabled={disabled}
                onClick={openPublishDialog}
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
        onPublished={onPublished}
      />
    </div>
  );
};
