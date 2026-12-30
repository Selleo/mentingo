import { Trash } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";

type LearningPathDeleteDialogProps = {
  isPending: boolean;
  onDelete: () => void;
};

export function LearningPathDeleteDialog({ isPending, onDelete }: LearningPathDeleteDialogProps) {
  const { t } = useTranslation();

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-mds-text-muted hover:text-error-700"
          disabled={isPending}
          aria-label={t("common.button.delete")}
        >
          <Trash className="size-4" aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogTitle className="text-xl font-semibold text-neutral-900">
          {t("adminLearningPathsView.deleteModal.title")}
        </DialogTitle>
        <DialogDescription className="mt-2 text-sm text-neutral-600">
          {t("adminLearningPathsView.deleteModal.description")}
        </DialogDescription>
        <div className="mt-6 flex justify-end gap-4">
          <DialogClose asChild>
            <Button variant="ghost" type="button">
              {t("common.button.cancel")}
            </Button>
          </DialogClose>
          <DialogClose asChild>
            <Button type="button" variant="destructive" onClick={onDelete}>
              {t("common.button.delete")}
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
