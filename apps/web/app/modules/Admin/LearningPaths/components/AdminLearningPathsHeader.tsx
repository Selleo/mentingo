import { Plus, Upload } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { PageHeader } from "~/components/PageHeader/PageHeader";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import { NativeArchiveImport } from "~/modules/Admin/AddCourse/components/NativeArchiveImport";

import { LEARNING_PATHS_PAGE_HANDLES } from "../../../../../e2e/data/learning-paths/handles";
import { LearningPathsSearchInput } from "../../../LearningPaths/components/LearningPathsSearchInput";
import { useAdminLearningPathsPageContext } from "../context/AdminLearningPathsPageContext";

export function AdminLearningPathsHeader() {
  const { t } = useTranslation();
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isImportWorking, setIsImportWorking] = useState(false);
  const { totalPaths, canCreateLearningPaths, canImportLearningPaths, openCreateCard } =
    useAdminLearningPathsPageContext();

  const closeImport = () => {
    setIsImportWorking(false);
    setIsImportOpen(false);
  };

  return (
    <PageHeader
      title={t("adminLearningPathsView.title")}
      headingTestId={LEARNING_PATHS_PAGE_HANDLES.HEADING}
      description={
        <>
          {t("adminLearningPathsView.description")}{" "}
          {t("adminLearningPathsView.summary", { count: totalPaths })}
        </>
      }
      actions={
        <>
          <LearningPathsSearchInput wrapperClassName="sm:w-72 sm:flex-none" />
          {canImportLearningPaths && (
            <Dialog
              open={isImportOpen}
              onOpenChange={(open) => {
                if (isImportWorking && !open) return;
                setIsImportOpen(open);
              }}
            >
              <DialogTrigger asChild>
                <Button type="button" variant="outline" className="gap-2">
                  <Upload className="size-4" />
                  {t("adminLearningPathsView.importPackage.title")}
                </Button>
              </DialogTrigger>
              <DialogContent
                className="max-h-[90vh] max-w-xl overflow-y-auto"
                aria-describedby={undefined}
                noCloseButton={isImportWorking}
              >
                <DialogHeader>
                  <DialogTitle>{t("adminLearningPathsView.importPackage.title")}</DialogTitle>
                </DialogHeader>
                <NativeArchiveImport
                  onCancel={closeImport}
                  onComplete={closeImport}
                  onWorkingChange={setIsImportWorking}
                />
              </DialogContent>
            </Dialog>
          )}
          {canCreateLearningPaths && (
            <Button
              type="button"
              variant="primary"
              className="gap-2"
              onClick={openCreateCard}
              data-testid={LEARNING_PATHS_PAGE_HANDLES.CREATE_BUTTON}
            >
              <Plus className="size-4" />
              {t("adminLearningPathsView.buttons.create")}
            </Button>
          )}
        </>
      }
    />
  );
}
