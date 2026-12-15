import { useTranslation } from "react-i18next";

import { TabNav, TabNavItem } from "~/components/ui/tab-nav";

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
  canShowChat: boolean;
  canShowStatistics: boolean;
  canShowStudents: boolean;
  onTabChange: (tab: CourseOverviewTab) => void;
};

export default function CourseOverviewTabs({
  activeTab,
  canShowChat,
  canShowStatistics,
  canShowStudents,
  onTabChange,
}: CourseOverviewTabsProps) {
  const { t } = useTranslation();

  return (
    <TabNav>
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
      {canShowStatistics && (
        <TabNavItem
          data-testid={COURSE_STATISTICS_HANDLES.COURSE_VIEW_STATISTICS_TAB}
          isActive={activeTab === COURSE_OVERVIEW_TABS.STATISTICS}
          onClick={() => onTabChange(COURSE_OVERVIEW_TABS.STATISTICS)}
        >
          {t("modernCourseView.contents.statistics")}
        </TabNavItem>
      )}
    </TabNav>
  );
}
