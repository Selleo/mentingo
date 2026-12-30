import { LearningPathsGrid } from "~/modules/LearningPaths/components/LearningPathsGrid";
import { LearningPathsNextPageLoader } from "~/modules/LearningPaths/components/LearningPathsNextPageLoader";

import { useAdminLearningPathsPageContext } from "../context/AdminLearningPathsPageContext";

import { AdminLearningPathCard } from "./AdminLearningPathCard";
import { AdminLearningPathsCreateButton } from "./AdminLearningPathsCreateButton";

export function AdminLearningPathsList() {
  const {
    learningPathPages,
    canCreateLearningPaths,
    hasNextLearningPathsPage,
    isFetchingNextLearningPathsPage,
    loadNextLearningPathsPage,
  } = useAdminLearningPathsPageContext();

  const shouldShowCreateTile = canCreateLearningPaths && !hasNextLearningPathsPage;

  return (
    <div className="flex flex-col">
      <LearningPathsGrid>
        {learningPathPages.flatMap((learningPathPage) =>
          learningPathPage.data.map((learningPath) => (
            <AdminLearningPathCard key={learningPath.id} learningPath={learningPath} />
          )),
        )}
        {shouldShowCreateTile && <AdminLearningPathsCreateButton />}
      </LearningPathsGrid>
      <LearningPathsNextPageLoader
        hasNextPage={hasNextLearningPathsPage}
        isFetchingNextPage={isFetchingNextLearningPathsPage}
        onLoadNextPage={loadNextLearningPathsPage}
      />
    </div>
  );
}
