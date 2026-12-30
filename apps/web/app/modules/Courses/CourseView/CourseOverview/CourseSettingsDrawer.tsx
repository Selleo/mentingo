import { Settings } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet";
import CoursePricing from "~/modules/Admin/EditCourse/CoursePricing/CoursePricing";
import CourseStatus from "~/modules/Admin/EditCourse/CourseStatus/CourseStatus";
import { EDIT_COURSE_TABS } from "~/modules/Admin/EditCourse/EditCourse.types";
import { useEditCourseTabs } from "~/modules/Admin/EditCourse/hooks/useEditCourseTabs";

import { COURSE_OVERVIEW_HANDLES } from "../../../../../e2e/data/courses/handles";

import CourseArchiveSetting from "./CourseArchiveSetting";
import CourseSettingsSharingTab from "./CourseSettingsSharingTab";

import type { SupportedLanguages } from "@repo/shared";
import type { CourseStatus as CourseStatusValue } from "~/api/queries/useCourses";

const SETTINGS_SECTIONS = {
  STATUS: "status",
  ARCHIVE: "archive",
  PRICING: "pricing",
  SHARING: "sharing",
} as const;

type CourseSettingsDrawerProps = {
  courseId: string;
  currency?: string;
  language: SupportedLanguages;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  priceInCents?: number;
  status: CourseStatusValue;
  isArchived: boolean;
  isSharedCourse: boolean;
  title: string;
  unsupportedLessonCount: number;
};

export default function CourseSettingsDrawer({
  courseId,
  currency,
  language,
  onOpenChange,
  open,
  priceInCents,
  status,
  isArchived,
  isSharedCourse,
  title,
  unsupportedLessonCount,
}: CourseSettingsDrawerProps) {
  const { t } = useTranslation();
  const courseTabs = useEditCourseTabs();
  const visibleCourseTabValues = new Set(courseTabs.map((tab) => tab.value));
  const showPricing = !isSharedCourse && visibleCourseTabValues.has(EDIT_COURSE_TABS.PRICING);
  const showSharing = !isSharedCourse && visibleCourseTabValues.has(EDIT_COURSE_TABS.EXPORTS);

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          data-testid={COURSE_OVERVIEW_HANDLES.SETTINGS_DRAWER}
          className="w-full p-0 sm:max-w-5xl"
        >
          <div className="flex h-dvh flex-col">
            <div className="border-b border-neutral-200 p-4 pr-14 md:p-6 md:pr-14">
              <SheetHeader className="space-y-0 text-left">
                <div className="flex items-center gap-3">
                  <Settings className="size-6 text-primary-700" />
                  <SheetTitle className="font-gothic text-2xl font-bold text-neutral-950">
                    {title}
                  </SheetTitle>
                </div>
                <SheetDescription className="sr-only">
                  {t("modernCourseView.overview.settingsDescription")}
                </SheetDescription>
              </SheetHeader>
            </div>

            <div className="flex min-w-0 flex-1 flex-col divide-y divide-neutral-200 overflow-auto px-4 md:px-6 [&>section]:py-6">
              {/* Editors of their own course change the status in the course settings card. */}
              {isSharedCourse && (
                <section
                  data-testid={COURSE_OVERVIEW_HANDLES.settingsSection(SETTINGS_SECTIONS.STATUS)}
                >
                  <CourseStatus
                    courseId={courseId}
                    status={status}
                    language={language}
                    className="max-w-none p-0"
                    variant="settings"
                  />
                </section>
              )}
              <section
                data-testid={COURSE_OVERVIEW_HANDLES.settingsSection(SETTINGS_SECTIONS.ARCHIVE)}
              >
                <CourseArchiveSetting courseId={courseId} isArchived={isArchived} />
              </section>
              {showPricing && (
                <section
                  data-testid={COURSE_OVERVIEW_HANDLES.settingsSection(SETTINGS_SECTIONS.PRICING)}
                >
                  <CoursePricing
                    courseId={courseId}
                    currency={currency}
                    priceInCents={priceInCents}
                    language={language}
                    className="max-w-none p-0"
                    variant="settings"
                  />
                </section>
              )}
              {showSharing && (
                <section
                  data-testid={COURSE_OVERVIEW_HANDLES.settingsSection(SETTINGS_SECTIONS.SHARING)}
                  className="flex flex-col gap-3"
                >
                  <h3 className="text-base font-semibold text-neutral-950">
                    {t("adminCourseView.sharedCourse.exportsTitle")}
                  </h3>
                  <CourseSettingsSharingTab
                    courseId={courseId}
                    language={language}
                    unsupportedLessonCount={unsupportedLessonCount}
                  />
                </section>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
