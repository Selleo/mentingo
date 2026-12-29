import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";

import { LEARNING_PATHS_PAGE_HANDLES } from "../../../../../e2e/data/learning-paths/handles";
import { useAdminLearningPathsPageContext } from "../context/AdminLearningPathsPageContext";

export function AdminLearningPathsCreateButton() {
  const { t } = useTranslation();
  const { openCreateCard } = useAdminLearningPathsPageContext();

  return (
    <button
      type="button"
      data-testid={LEARNING_PATHS_PAGE_HANDLES.CREATE_TILE}
      className="flex min-h-[200px] w-full flex-col items-center justify-center gap-3 rounded-mds-card border border-dashed border-mds-border-strong p-mds-24 text-center font-mds-display text-sm font-semibold text-primary-700 transition-colors hover:border-primary-400 hover:bg-primary-50"
      onClick={openCreateCard}
    >
      <span className="grid size-12 place-items-center rounded-full bg-primary-50">
        <Plus className="size-5" />
      </span>
      {t("adminLearningPathsView.buttons.create")}
    </button>
  );
}
