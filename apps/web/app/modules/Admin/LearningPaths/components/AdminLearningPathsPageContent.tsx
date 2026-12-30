import { useTranslation } from "react-i18next";

import { PageWrapper } from "~/components/PageWrapper";
import { CoursesViewToggle } from "~/modules/Courses/components/CoursesViewToggle";
import { COURSES_CATALOGUE_PATH, COURSES_VIEWS } from "~/modules/Courses/utils/coursesView";
import { LearningPathsSearchInput } from "~/modules/LearningPaths/components/LearningPathsSearchInput";

import { LEARNING_PATHS_PAGE_HANDLES } from "../../../../../e2e/data/learning-paths/handles";

import { AdminLearningPathsCreatePanel } from "./AdminLearningPathsCreatePanel";
import { AdminLearningPathsHeader } from "./AdminLearningPathsHeader";
import { AdminLearningPathsList } from "./AdminLearningPathsList";

export function AdminLearningPathsPageContent() {
  const { t } = useTranslation();

  return (
    <PageWrapper
      className="mb-8"
      breadcrumbs={[
        { title: t("navigationSideBar.courses"), href: COURSES_CATALOGUE_PATH },
        {
          title: t("adminLearningPathsView.breadcrumbs.learningPaths"),
          href: "/development-paths",
        },
      ]}
    >
      <section
        className="flex flex-col gap-mds-24"
        data-testid={LEARNING_PATHS_PAGE_HANDLES.ADMIN_PAGE}
      >
        <AdminLearningPathsHeader />
        <CoursesViewToggle active={COURSES_VIEWS.PATHS} />
        <LearningPathsSearchInput />
        <AdminLearningPathsList />
        <AdminLearningPathsCreatePanel />
      </section>
    </PageWrapper>
  );
}
