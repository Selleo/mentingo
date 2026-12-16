import { ArrowUpCircle, Layers } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { match, P } from "ts-pattern";

import { useSwitchToNewestCourseVersion } from "~/api/mutations/useSwitchToNewestCourseVersion";
import { useMyCourseVersion } from "~/api/queries/useMyCourseVersion";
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
    <div
      role="status"
      data-testid={COURSE_VERSION_HANDLES.LEARNER_BANNER}
      className="flex flex-col items-start justify-between gap-mds-12 rounded-mds-card border border-dashed border-primary-300 bg-primary-100 px-mds-24 py-mds-16 md:flex-row md:items-center"
    >
      <div className="flex min-w-0 items-center gap-mds-12">
        <Layers aria-hidden className="size-5 shrink-0 text-primary-600" />
        <p className="min-w-0 font-mds-display text-base font-semibold text-mds-text">
          {t("courseVersion.learnerBanner.title")}
        </p>
      </div>
      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogTrigger asChild>
          <Button
            data-testid={COURSE_VERSION_HANDLES.LEARNER_SWITCH_BUTTON}
            variant="outline"
            className="flex shrink-0 items-center gap-2"
            disabled={isPending}
          >
            <ArrowUpCircle aria-hidden className="size-4" />
            {t("courseVersion.learnerBanner.switch", { version: newestVersion })}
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
  );
}
