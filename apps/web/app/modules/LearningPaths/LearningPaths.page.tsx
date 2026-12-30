import { Navigate } from "@remix-run/react";
import { PERMISSIONS } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { usePublicGlobalSettingsSuspense } from "~/api/queries/usePublicGlobalSettingsSuspense";
import { hasAnyPermission } from "~/common/permissions/permission.utils";
import { PageWrapper } from "~/components/PageWrapper";
import { RequireAuthenticatedUser } from "~/Guards/RequireAuthenticatedUser";
import { usePermissions } from "~/hooks/usePermissions";
import AdminLearningPathsPage from "~/modules/Admin/LearningPaths/LearningPaths.page";
import { COURSES_CATALOGUE_PATH } from "~/modules/Courses/utils/coursesView";
import { setPageTitle } from "~/utils/setPageTitle";

import { LEARNING_PATHS_PAGE_HANDLES } from "../../../e2e/data/learning-paths/handles";
import { LOGIN_REDIRECT_URL } from "../Auth/constants";

import { LearningPathsEmptyState } from "./components/LearningPathsEmptyState";
import { LearningPathsGrid } from "./components/LearningPathsGrid";
import { LearningPathsNextPageLoader } from "./components/LearningPathsNextPageLoader";
import { LearningPathsPageHeader } from "./components/LearningPathsPageHeader";
import { StudentLearningPathCard } from "./components/StudentLearningPathCard";
import { useStudentLearningPathsPage } from "./hooks/useStudentLearningPathsPage";
import { getLearningPathViewerAccess } from "./utils/learningPathViewerAccess";

import type { MetaFunction } from "@remix-run/react";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.learningPaths");

function StudentLearningPathsPage({
  canSelfEnroll,
  showCourseProgress,
}: {
  canSelfEnroll: boolean;
  showCourseProgress: boolean;
}) {
  const { t } = useTranslation();
  const {
    language,
    learningPathPages,
    totalPaths,
    hasNextLearningPathsPage,
    isFetchingNextLearningPathsPage,
    loadNextLearningPathsPage,
    enrollLearningPath,
    isEnrollPending,
  } = useStudentLearningPathsPage();

  return (
    <PageWrapper
      className="mb-8"
      breadcrumbs={[
        { title: t("navigationSideBar.courses"), href: COURSES_CATALOGUE_PATH },
        {
          title: t("learningPathsView.breadcrumbs.learningPaths"),
          href: "/development-paths",
        },
      ]}
    >
      <section className="flex flex-col gap-mds-24" data-testid={LEARNING_PATHS_PAGE_HANDLES.PAGE}>
        <LearningPathsPageHeader />

        <LearningPathsGrid>
          {learningPathPages.flatMap((learningPathPage) =>
            learningPathPage.data.map((learningPath) => (
              <StudentLearningPathCard
                key={learningPath.id}
                learningPath={learningPath}
                language={language}
                isPending={isEnrollPending}
                onEnroll={enrollLearningPath}
                canSelfEnroll={canSelfEnroll}
                showCourseProgress={showCourseProgress}
              />
            )),
          )}
        </LearningPathsGrid>
        <LearningPathsNextPageLoader
          hasNextPage={hasNextLearningPathsPage}
          isFetchingNextPage={isFetchingNextLearningPathsPage}
          onLoadNextPage={loadNextLearningPathsPage}
        />

        {!totalPaths && <LearningPathsEmptyState />}
      </section>
    </PageWrapper>
  );
}

function LearningPathsPageContent() {
  const { permissions } = usePermissions();
  const { data: globalSettings } = usePublicGlobalSettingsSuspense();

  const canAccessLearningPathAdmin = hasAnyPermission(permissions, [
    PERMISSIONS.LEARNING_PATH_CREATE,
    PERMISSIONS.LEARNING_PATH_UPDATE,
    PERMISSIONS.LEARNING_PATH_UPDATE_OWN,
    PERMISSIONS.LEARNING_PATH_COURSE_UPDATE,
    PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN,
    PERMISSIONS.LEARNING_PATH_DELETE,
    PERMISSIONS.LEARNING_PATH_ENROLLMENT,
    PERMISSIONS.LEARNING_PATH_EXPORT,
  ]);

  if (globalSettings?.learningPathsEnabled === false) {
    return <Navigate to={LOGIN_REDIRECT_URL} replace />;
  }

  return canAccessLearningPathAdmin ? (
    <AdminLearningPathsPage />
  ) : (
    <StudentLearningPathsPage {...getLearningPathViewerAccess(permissions)} />
  );
}

export default function LearningPathsPage() {
  return (
    <RequireAuthenticatedUser>
      <LearningPathsPageContent />
    </RequireAuthenticatedUser>
  );
}
