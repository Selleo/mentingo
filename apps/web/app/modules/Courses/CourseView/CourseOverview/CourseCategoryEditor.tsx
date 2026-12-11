import { Link } from "@remix-run/react";
import { Pencil, Settings } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { statusBadgeVariants } from "~/components/ui/status-badge";
import { cn } from "~/lib/utils";

import { COURSE_SETTINGS_HANDLES } from "../../../../../e2e/data/courses/handles";

type CategoryOption = {
  id: string;
  title: string;
};

type CourseCategoryEditorProps = {
  canEdit: boolean;
  canManageCategories: boolean;
  categories: CategoryOption[];
  categoryId: string;
  categoryTitle: string;
  disabled: boolean;
  isEditing: boolean;
  onChange: (categoryId: string) => Promise<void>;
  onClose: () => void;
  onEdit: () => void;
};

export default function CourseCategoryEditor({
  canEdit,
  canManageCategories,
  categories,
  categoryId,
  categoryTitle,
  disabled,
  isEditing,
  onChange,
  onClose,
  onEdit,
}: CourseCategoryEditorProps) {
  const { t } = useTranslation();
  const hasSelectedCategory = categories.some((category) => category.id === categoryId);

  return (
    <div className="flex flex-wrap items-center gap-mds-8">
      {canEdit && isEditing ? (
        <Select
          open={isEditing}
          value={hasSelectedCategory ? categoryId : ""}
          disabled={disabled}
          onValueChange={(selectedCategoryId) => {
            void onChange(selectedCategoryId);
          }}
          onOpenChange={(open) => {
            if (!open) {
              onClose();
            }
          }}
        >
          <SelectTrigger
            id="course-category"
            data-testid={COURSE_SETTINGS_HANDLES.CATEGORY_SELECT}
            className={cn(
              statusBadgeVariants({ variant: "accent" }),
              // The field's grey placeholder colour and dimmed chevron would make the badge look disabled.
              "h-mds-24 min-w-40 gap-x-mds-8 border-0 px-mds-12 py-0 shadow-lg focus:ring-2 focus:ring-white/70 data-[placeholder]:text-black [&>svg]:opacity-100",
            )}
          >
            <SelectValue placeholder={categoryTitle} />
          </SelectTrigger>

          <SelectContent className="border-neutral-200 bg-white text-neutral-950 shadow-xl">
            {categories.map((category) => (
              <SelectItem
                key={category.id}
                value={category.id}
                data-testid={COURSE_SETTINGS_HANDLES.categoryOption(category.title)}
                className="cursor-pointer focus:bg-neutral-100 focus:text-neutral-950"
              >
                {category.title}
              </SelectItem>
            ))}

            {canManageCategories && (
              <div className="mt-1 border-t border-neutral-200 pt-1">
                {/* Styled like a select option (icon in the check mark column) instead of a button. */}
                <Link
                  to="/admin/categories"
                  className="relative flex w-full items-center rounded-sm py-1.5 pl-8 pr-2 text-sm text-primary-700 outline-none hover:bg-neutral-100 focus-visible:bg-neutral-100"
                >
                  <Settings aria-hidden className="absolute left-2 size-3.5" />
                  {t("modernCourseView.overview.manageCategories")}
                </Link>
              </div>
            )}
          </SelectContent>
        </Select>
      ) : (
        <button
          type="button"
          data-testid={COURSE_SETTINGS_HANDLES.CATEGORY_SELECT}
          disabled={!canEdit}
          onClick={() => {
            if (canEdit) {
              onEdit();
            }
          }}
          className={cn(
            statusBadgeVariants({ variant: "accent" }),
            "h-mds-24 gap-x-mds-8 px-mds-12 py-0 outline-2 outline-offset-2 transition-all duration-200 disabled:cursor-default",
            canEdit &&
              "cursor-pointer outline-dashed outline-transparent hover:outline-white focus-visible:outline-white",
          )}
        >
          {categoryTitle}
          {canEdit && <Pencil aria-hidden className="size-3 shrink-0" />}
        </button>
      )}
    </div>
  );
}
