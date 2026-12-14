import { useState } from "react";
import { useTranslation } from "react-i18next";
import { match, P } from "ts-pattern";

import { useSwitchToNewestCourseVersion } from "~/api/mutations/useSwitchToNewestCourseVersion";
import { useMyCourseVersion } from "~/api/queries/useMyCourseVersion";
import { Alert, AlertTitle } from "~/components/ui/alert";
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

import { COURSE_VERSION_HANDLES } from "../../../../e2e/data/courses/handles";
import { useCourseAccessProvider } from "../context/CourseAccessProvider";

/** Tells an enrolled learner a newer course version exists and lets them move to it. */
export function CourseVersionBanner() {
  const { t } = useTranslation();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const { course, isEffectiveStudentExperience } = useCourseAccessProvider();
  const canSwitch = Boolean(course.enrolled) && isEffectiveStudentExperience;
  const { data: myVersion } = useMyCourseVersion(course.id, canSwitch);
  const { mutate: switchToNewest, isPending } = useSwitchToNewestCourseVersion();

  if (!canSwitch || !myVersion?.newerVersionAvailable || !myVersion.learnerVersion) return null;

  const newestVersion = formatCourseVersion(myVersion.newestVersion);
  const switchConsequence = match(myVersion)
    .with({ completedLearnerVersion: true }, () =>
      t("courseVersion.learnerBanner.confirmStartsOver"),
    )
    .with({ lessonsToRedoCount: P.number.positive() }, ({ lessonsToRedoCount }) =>
      t("courseVersion.learnerBanner.confirmLessonsToRedo", { count: lessonsToRedoCount }),
    )
    .otherwise(() => t("courseVersion.learnerBanner.confirmKeepsProgress"));

  const confirmSwitch = () =>
    switchToNewest(course.id, { onSuccess: () => setIsConfirmOpen(false) });

  return (
    <Alert data-testid={COURSE_VERSION_HANDLES.LEARNER_BANNER}>
      <div className="flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
        <AlertTitle className="mb-0">{t("courseVersion.learnerBanner.title")}</AlertTitle>
        <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
          <DialogTrigger asChild>
            <Button data-testid={COURSE_VERSION_HANDLES.LEARNER_SWITCH_BUTTON} disabled={isPending}>
              {t("courseVersion.learnerBanner.switch")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                {t("courseVersion.learnerBanner.confirmTitle", { version: newestVersion })}
              </DialogTitle>
              <DialogDescription>
                {switchConsequence} {t("courseVersion.learnerBanner.confirmNoWayBack")}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
              <DialogClose asChild>
                <Button variant="outline" disabled={isPending}>
                  {t("common.button.cancel")}
                </Button>
              </DialogClose>
              <Button onClick={confirmSwitch} disabled={isPending}>
                {t("courseVersion.learnerBanner.confirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </Alert>
  );
}
