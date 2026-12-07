import { CircleAlert, Edit2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { TabNavItem, tabNavClassName } from "~/components/ui/tab-nav";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";

import {
  COURSE_DISCUSSION_HANDLES,
  COURSE_OVERVIEW_HANDLES,
} from "../../../../../e2e/data/courses/handles";
import { COURSE_STATISTICS_HANDLES } from "../../../../../e2e/data/statistics/handles";

export const COURSE_OVERVIEW_TABS = {
  TOC: "toc",
  ABOUT: "about",
  STATISTICS: "statistics",
  CHAT: "chat",
  STUDENTS: "students",
} as const;

export type CourseOverviewTab = (typeof COURSE_OVERVIEW_TABS)[keyof typeof COURSE_OVERVIEW_TABS];

/** Lets a link open the course on a given overview tab, e.g. `?tab=statistics`. */
export const COURSE_OVERVIEW_TAB_SEARCH_PARAM = "tab";

export const isCourseOverviewTab = (value: string | null): value is CourseOverviewTab =>
  Object.values<string | null>(COURSE_OVERVIEW_TABS).includes(value);

type CourseOverviewTabsProps = {
  activeTab: CourseOverviewTab;
  canEditContent: boolean;
  canShowChat: boolean;
  canShowStatistics: boolean;
  canShowStudents: boolean;
  hasMissingTranslations: boolean;
  onEditContent: () => void;
  onTabChange: (tab: CourseOverviewTab) => void;
};

export default function CourseOverviewTabs({
  activeTab,
  canEditContent,
  canShowChat,
  canShowStatistics,
  canShowStudents,
  hasMissingTranslations,
  onEditContent,
  onTabChange,
}: CourseOverviewTabsProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-start justify-between gap-3 border-b border-mds-border sm:flex-row sm:items-end">
      <div className={cn(tabNavClassName, "w-full border-b-0 sm:w-auto")}>
        <TabNavItem
          isActive={activeTab === COURSE_OVERVIEW_TABS.TOC}
          onClick={() => onTabChange(COURSE_OVERVIEW_TABS.TOC)}
        >
          {t("modernCourseView.contents.title")}
        </TabNavItem>
        <TabNavItem
          data-testid={COURSE_OVERVIEW_HANDLES.ABOUT_TAB}
          isActive={activeTab === COURSE_OVERVIEW_TABS.ABOUT}
          onClick={() => onTabChange(COURSE_OVERVIEW_TABS.ABOUT)}
        >
          {t("modernCourseView.contents.about")}
        </TabNavItem>
        {canShowStatistics && (
          <TabNavItem
            data-testid={COURSE_STATISTICS_HANDLES.COURSE_VIEW_STATISTICS_TAB}
            isActive={activeTab === COURSE_OVERVIEW_TABS.STATISTICS}
            onClick={() => onTabChange(COURSE_OVERVIEW_TABS.STATISTICS)}
          >
            {t("modernCourseView.contents.statistics")}
          </TabNavItem>
        )}
        {canShowChat && (
          <TabNavItem
            data-testid={COURSE_DISCUSSION_HANDLES.TAB}
            isActive={activeTab === COURSE_OVERVIEW_TABS.CHAT}
            onClick={() => onTabChange(COURSE_OVERVIEW_TABS.CHAT)}
          >
            {t("studentCourseView.tabs.chat")}
          </TabNavItem>
        )}
        {canShowStudents && (
          <TabNavItem
            data-testid={COURSE_OVERVIEW_HANDLES.STUDENTS_TAB}
            isActive={activeTab === COURSE_OVERVIEW_TABS.STUDENTS}
            onClick={() => onTabChange(COURSE_OVERVIEW_TABS.STUDENTS)}
          >
            {t("modernCourseView.contents.students")}
          </TabNavItem>
        )}
      </div>
      {canEditContent && (
        <div className="mb-3 flex items-center gap-2">
          {hasMissingTranslations && (
            <TooltipProvider delayDuration={0}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-10 text-warning-800 hover:text-warning-800 hover:bg-white"
                    aria-label={t("modernCourseView.contents.missingTranslationsTitle")}
                  >
                    <CircleAlert className="size-7" aria-hidden />
                  </Button>
                </TooltipTrigger>
                <TooltipContent
                  side="top"
                  sideOffset={8}
                  className="w-96 max-w-[calc(100vw-2rem)] p-4"
                >
                  <p className="text-sm font-semibold">
                    {t("modernCourseView.contents.missingTranslationsTitle")}
                  </p>
                  <p className="mt-2 text-sm leading-5">
                    {t("modernCourseView.contents.missingTranslationsDescription")}
                  </p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          <Button variant="primary" onClick={onEditContent} className="flex items-center gap-2">
            <Edit2 className="size-4" />
            <span className="text-sm font-semibold">{t("modernCourseView.contents.edit")}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
