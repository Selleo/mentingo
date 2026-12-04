import { useLocation, useNavigate, useSearchParams } from "@remix-run/react";
import {
  COURSE_DISCUSSION_URL_PARAMS,
  COURSE_ORIGIN_TYPES,
  PERMISSIONS,
  type SupportedLanguages,
} from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries";
import { useMissingTranslations } from "~/api/queries/admin/useHasMissingTranslations";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { canManageCourseByAuthor, hasPermission } from "~/common/permissions/permission.utils";
import { cn } from "~/lib/utils";
import { ChapterListOverview } from "~/modules/Courses/CourseView/components/ChapterListOverview";
import { LessonStatusLegend } from "~/modules/Courses/CourseView/components/LessonStatusLegend";

import { useCourseAccessProvider } from "../../context/CourseAccessProvider";
import { CourseAdminStatistics } from "../CourseAdminStatistics/CourseAdminStatistics";
import { CourseChatTab } from "../CourseChat/CourseChatTab";

import CourseOverviewTabs, {
  COURSE_OVERVIEW_TAB_SEARCH_PARAM,
  COURSE_OVERVIEW_TABS,
  type CourseOverviewTab,
  isCourseOverviewTab,
} from "./CourseOverviewTabs";

type TableOfContentProps = {
  language: SupportedLanguages;
};

export function TableOfContent({ language }: TableOfContentProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();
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

  const activeTab =
    selectedTab === COURSE_OVERVIEW_TABS.CHAT && !canShowChat
      ? COURSE_OVERVIEW_TABS.TOC
      : selectedTab;

  const canDeleteAnyMessage = hasPermission(
    permissions,
    PERMISSIONS.COURSE_DISCUSSION_MESSAGE_DELETE,
  );
  const canShowStatistics =
    !isCourseStudentModeActive &&
    ((canManageCourse && hasPermission(permissions, PERMISSIONS.COURSE_STATISTICS)) ||
      hasPermission(permissions, PERMISSIONS.MANAGED_GROUP_RESULTS_READ));
  const shouldShowTabs = isAdminExperience || canShowChat || canShowStatistics;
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

  return (
    <div data-section="toc" className="flex min-w-0 flex-col gap-y-mds-16">
      {shouldShowTabs && (
        <CourseOverviewTabs
          activeTab={activeTab}
          canEditContent={canEditContent}
          canShowChat={canShowChat}
          canShowStatistics={canShowStatistics}
          hasMissingTranslations={hasMissingTranslations}
          onEditContent={navigateToCourseEditor}
          onTabChange={setActiveTab}
        />
      )}

      {activeTab === COURSE_OVERVIEW_TABS.TOC && !isPreviewMode && <LessonStatusLegend />}

      <div
        className={cn(
          "overflow-hidden rounded-2xl bg-white shadow-lg",
          activeTab !== COURSE_OVERVIEW_TABS.TOC && "p-4 md:p-6",
        )}
      >
        {!shouldShowTabs && (
          <div className="px-4 pt-4 md:px-6 md:pt-6">
            <h2 className="font-gothic text-xl font-bold text-neutral-950 md:text-2xl">
              {t("modernCourseView.contents.title")}
            </h2>
          </div>
        )}

        {activeTab === COURSE_OVERVIEW_TABS.TOC && <ChapterListOverview />}

        {canShowStatistics && activeTab === COURSE_OVERVIEW_TABS.STATISTICS && (
          <CourseAdminStatistics course={course} canManageCourse={canShowStatistics} />
        )}

        {canShowChat && activeTab === COURSE_OVERVIEW_TABS.CHAT && currentUser && (
          <CourseChatTab
            key={threadRequest.count}
            courseId={course.id}
            currentUserId={currentUser.id}
            canDeleteAnyMessage={canDeleteAnyMessage}
            requestedThreadId={threadRequest.threadId}
            onRequestedThreadShown={forgetRequestedThread}
          />
        )}
      </div>
    </div>
  );
}
