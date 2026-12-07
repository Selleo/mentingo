import { useLocation, useNavigate, useSearchParams } from "@remix-run/react";
import {
  COURSE_DISCUSSION_URL_PARAMS,
  COURSE_ORIGIN_TYPES,
  PERMISSIONS,
  type SupportedLanguages,
} from "@repo/shared";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";

import { useCurrentUser } from "~/api/queries";
import { useMissingTranslations } from "~/api/queries/admin/useHasMissingTranslations";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { canManageCourseByAuthor, hasPermission } from "~/common/permissions/permission.utils";
import { cn } from "~/lib/utils";
import { CourseEnrolled } from "~/modules/Admin/EditCourse/CourseEnrolled/CourseEnrolled";
import { EDIT_COURSE_TABS } from "~/modules/Admin/EditCourse/EditCourse.types";
import { useEditCourseTabs } from "~/modules/Admin/EditCourse/hooks/useEditCourseTabs";
import { ChapterListOverview } from "~/modules/Courses/CourseView/components/ChapterListOverview";
import { LessonStatusLegend } from "~/modules/Courses/CourseView/components/LessonStatusLegend";

import { useCourseAccessProvider } from "../../context/CourseAccessProvider";
import { CourseAboutTab } from "../CourseAbout/CourseAboutTab";
import { CourseAdminStatistics } from "../CourseAdminStatistics/CourseAdminStatistics";
import { CourseChatTab } from "../CourseChat/CourseChatTab";

import CourseOverviewTabs, {
  COURSE_OVERVIEW_TAB_SEARCH_PARAM,
  COURSE_OVERVIEW_TABS,
  type CourseOverviewTab,
  isCourseOverviewTab,
} from "./CourseOverviewTabs";

type TableOfContentProps = {
  idOrSlug: string;
  language: SupportedLanguages;
};

export function TableOfContent({ idOrSlug, language }: TableOfContentProps) {
  const navigate = useNavigate();
  const { course, isAdminExperience, isCourseStudentModeActive, isPreviewMode } =
    useCourseAccessProvider();
  const { data: currentUser } = useCurrentUser();
  const { data: globalSettings } = useGlobalSettings();
  const { data: missingTranslationsResponse } = useMissingTranslations(
    course.id,
    language,
    isAdminExperience,
  );

  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const isDiscussionLinked =
    searchParams.get(COURSE_DISCUSSION_URL_PARAMS.TAB) === COURSE_DISCUSSION_URL_PARAMS.TAB_VALUE;
  const linkedThreadId = searchParams.get(COURSE_DISCUSSION_URL_PARAMS.THREAD) ?? undefined;

  const [selectedTab, setActiveTab] = useState<CourseOverviewTab>(() => {
    if (isDiscussionLinked) return COURSE_OVERVIEW_TABS.CHAT;

    const requestedTab = searchParams.get(COURSE_OVERVIEW_TAB_SEARCH_PARAM);
    return isCourseOverviewTab(requestedTab) ? requestedTab : COURSE_OVERVIEW_TABS.TOC;
  });
  const [threadRequest, setThreadRequest] = useState({
    threadId: isDiscussionLinked ? linkedThreadId : undefined,
    count: 0,
  });
  const handledLinkKey = useRef(isDiscussionLinked ? location.key : null);

  const permissions = currentUser?.permissions ?? [];
  const canManageCourse = canManageCourseByAuthor({
    permissions,
    courseAuthorId: course.authorId,
    currentUserId: currentUser?.id,
  });
  const canShowChat = Boolean(
    globalSettings?.courseDiscussionsEnabled &&
      course.enrolled &&
      currentUser &&
      hasPermission(permissions, PERMISSIONS.COURSE_DISCUSSION_READ),
  );

  const courseEditTabs = useEditCourseTabs();
  // Same rule as the old "Enrolled students" settings tab, hidden in learning mode.
  const canShowStudents =
    isAdminExperience && courseEditTabs.some((tab) => tab.value === EDIT_COURSE_TABS.ENROLLED);

  const isUnavailableTabSelected =
    (selectedTab === COURSE_OVERVIEW_TABS.CHAT && !canShowChat) ||
    (selectedTab === COURSE_OVERVIEW_TABS.STUDENTS && !canShowStudents);
  const activeTab = isUnavailableTabSelected ? COURSE_OVERVIEW_TABS.TOC : selectedTab;

  const canDeleteAnyMessage = hasPermission(
    permissions,
    PERMISSIONS.COURSE_DISCUSSION_MESSAGE_DELETE,
  );
  const canShowStatistics =
    !isCourseStudentModeActive &&
    ((canManageCourse && hasPermission(permissions, PERMISSIONS.COURSE_STATISTICS)) ||
      hasPermission(permissions, PERMISSIONS.MANAGED_GROUP_RESULTS_READ));
  const hasMissingTranslations = missingTranslationsResponse?.data.hasMissingTranslations ?? false;
  const canEditContent = isAdminExperience && course.originType !== COURSE_ORIGIN_TYPES.EXPORTED;

  const navigateToCourseEditor = () => {
    navigate(`/admin/beta-courses/${course.id}`);
  };

  useEffect(() => {
    if (!isDiscussionLinked) return;

    if (handledLinkKey.current !== location.key) {
      handledLinkKey.current = location.key;
      setActiveTab(COURSE_OVERVIEW_TABS.CHAT);
      setThreadRequest(({ count }) => ({ threadId: linkedThreadId, count: count + 1 }));
    }

    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(COURSE_DISCUSSION_URL_PARAMS.TAB);
        next.delete(COURSE_DISCUSSION_URL_PARAMS.THREAD);

        return next;
      },
      { replace: true },
    );
  }, [isDiscussionLinked, linkedThreadId, location.key, setSearchParams]);

  const forgetRequestedThread = useCallback(
    () => setThreadRequest(({ count }) => ({ threadId: undefined, count })),
    [],
  );

  useEffect(() => {
    if (currentUser && !canShowStatistics && activeTab === COURSE_OVERVIEW_TABS.STATISTICS) {
      setActiveTab(COURSE_OVERVIEW_TABS.TOC);
    }
  }, [activeTab, canShowStatistics, currentUser]);

  const isStatisticsTabShown = canShowStatistics && activeTab === COURSE_OVERVIEW_TABS.STATISTICS;
  const isAboutTabShown = activeTab === COURSE_OVERVIEW_TABS.ABOUT;
  // These tabs lay their own white cards on the page background instead of the shared white panel.
  const isChatTabShown =
    canShowChat && activeTab === COURSE_OVERVIEW_TABS.CHAT && Boolean(currentUser);
  const isStudentsTabShown = activeTab === COURSE_OVERVIEW_TABS.STUDENTS;
  const isCardlessTabShown =
    isStatisticsTabShown || isAboutTabShown || isChatTabShown || isStudentsTabShown;

  return (
    <div data-section="toc" className="flex min-w-0 flex-col gap-y-mds-16">
      <CourseOverviewTabs
        activeTab={activeTab}
        canEditContent={canEditContent}
        canShowChat={canShowChat}
        canShowStatistics={canShowStatistics}
        canShowStudents={canShowStudents}
        hasMissingTranslations={hasMissingTranslations}
        onEditContent={navigateToCourseEditor}
        onTabChange={setActiveTab}
      />

      {activeTab === COURSE_OVERVIEW_TABS.TOC && !isPreviewMode && <LessonStatusLegend />}

      {isAboutTabShown && <CourseAboutTab idOrSlug={idOrSlug} language={language} />}

      {isChatTabShown && currentUser && (
        <CourseChatTab
          key={threadRequest.count}
          courseId={course.id}
          currentUserId={currentUser.id}
          canDeleteAnyMessage={canDeleteAnyMessage}
          requestedThreadId={threadRequest.threadId}
          onRequestedThreadShown={forgetRequestedThread}
        />
      )}

      {isStudentsTabShown && (
        <Suspense fallback={<div className="h-48 animate-pulse rounded-xl bg-neutral-100" />}>
          <CourseEnrolled courseId={course.id} language={language} />
        </Suspense>
      )}

      {isStatisticsTabShown && (
        <CourseAdminStatistics course={course} canManageCourse={canShowStatistics} />
      )}

      <div
        hidden={isCardlessTabShown}
        className={cn(
          "overflow-hidden rounded-2xl bg-white shadow-lg",
          activeTab !== COURSE_OVERVIEW_TABS.TOC && "p-4 md:p-6",
        )}
      >
        {activeTab === COURSE_OVERVIEW_TABS.TOC && <ChapterListOverview />}
      </div>
    </div>
  );
}
