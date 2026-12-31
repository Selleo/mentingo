import { Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { TableCell, TableRow } from "~/components/ui/table";
import { cn } from "~/lib/utils";
import { CreatorDiffText } from "~/modules/LiveCreators/CreatorChanges";
import { CreatorItemBadge } from "~/modules/LiveCreators/CreatorItemBadge";
import { CreatorItemControls } from "~/modules/LiveCreators/CreatorItemControls";
import { useCreatorDiff } from "~/modules/LiveCreators/useCreatorDiff";
import { creatorItemClassName, useCreatorItem } from "~/modules/LiveCreators/useCreatorItem";

import { COMPETENCIES_HANDLES } from "../../../../e2e/data/competencies/handles";

import type { CompetencyCategory } from "../competencies.types";

type CompetenciesCategoryRowProps = {
  category: CompetencyCategory;
  onEdit: () => void;
  onDelete: () => void;
};

export function CompetenciesCategoryRow({
  category,
  onEdit,
  onDelete,
}: CompetenciesCategoryRowProps) {
  const { t } = useTranslation();
  const { id, name, competencyCount } = category;
  const { ref, active, highlighted, status } = useCreatorItem<HTMLTableRowElement>(id);
  const isRemoved = status === "removed";
  const { row } = useCreatorDiff(id);
  return (
    <TableRow
      ref={ref}
      data-testid={COMPETENCIES_HANDLES.CATEGORY_ROW(id)}
      className={cn("group/ai", creatorItemClassName({ active, highlighted }))}
    >
      <TableCell className="body-sm-md pl-6 text-neutral-950">
        <span className="flex flex-wrap items-center gap-mds-8">
          <span className={cn({ "text-mds-text-muted line-through": isRemoved })}>
            <CreatorDiffText row={row("name")}>{name}</CreatorDiffText>
          </span>
          <CreatorItemBadge id={id} label={name} kind="category" />
        </span>
      </TableCell>
      <TableCell className="body-sm text-neutral-900">{competencyCount}</TableCell>
      <TableCell className="pr-6">
        <div className="flex items-center justify-end gap-1">
          <CreatorItemControls id={id} label={name} kind="category" />
          {!isRemoved && (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`${t("competencies.edit")}: ${name}`}
                onClick={onEdit}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-neutral-700 hover:text-error-700"
                aria-label={`${t("common.button.delete")}: ${name}`}
                onClick={onDelete}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
