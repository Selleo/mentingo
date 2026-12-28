import { useTranslation } from "react-i18next";

import { PageHeader } from "~/components/PageHeader/PageHeader";
import { CoursesViewToggle } from "~/modules/Courses/components/CoursesViewToggle";
import { COURSES_VIEWS } from "~/modules/Courses/utils/coursesView";

import { LEARNING_PATHS_PAGE_HANDLES } from "../../../../e2e/data/learning-paths/handles";

import { LearningPathsSearchInput } from "./LearningPathsSearchInput";

export function LearningPathsPageHeader() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-4 lg:p-0">
      <PageHeader
        title={t("learningPathsView.title")}
        headingTestId={LEARNING_PATHS_PAGE_HANDLES.HEADING}
        description={t("learningPathsView.description")}
      />
      <CoursesViewToggle active={COURSES_VIEWS.PATHS} />
      <LearningPathsSearchInput />
    </div>
  );
}
