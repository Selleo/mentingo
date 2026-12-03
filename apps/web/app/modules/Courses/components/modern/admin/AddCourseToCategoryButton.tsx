import { Link } from "@remix-run/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import {
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { buildAddCourseFromCategoryPath } from "~/modules/Admin/AddCourse/utils/addCourseOrigin";

import { COURSES_INLINE_EDIT_HANDLES } from "../../../../../../e2e/data/courses/handles";

type AddCourseToCategoryButtonProps = {
  categoryId: string;
  categoryTitle: string;
};

export function AddCourseToCategoryButton({
  categoryId,
  categoryTitle,
}: AddCourseToCategoryButtonProps) {
  const { t } = useTranslation();
  const label = t("studentCoursesView.modernView.inlineEdit.addCourseTo", {
    category: categoryTitle,
  });

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button asChild variant="outline" size="icon" className="shrink-0">
            <Link
              to={buildAddCourseFromCategoryPath(categoryId)}
              aria-label={label}
              data-testid={COURSES_INLINE_EDIT_HANDLES.addCourseButton(categoryId)}
            >
              <Plus className="size-5" aria-hidden="true" />
            </Link>
          </Button>
        </TooltipTrigger>
        <TooltipContent
          side="top"
          className="rounded bg-black px-2 py-1 text-sm text-white shadow-md"
        >
          {label}
          <TooltipArrow className="fill-black" />
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
