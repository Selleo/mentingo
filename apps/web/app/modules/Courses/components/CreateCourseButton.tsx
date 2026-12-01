import { Link } from "@remix-run/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";

import { COURSES_PAGE_HANDLES } from "../../../../e2e/data/courses/handles";

/** Opens course creation; shown next to the catalogue/table toggle in both views. */
export function CreateCourseButton() {
  const { t } = useTranslation();

  return (
    <Button asChild variant="primary" className="gap-2 shadow-sm">
      <Link data-testid={COURSES_PAGE_HANDLES.CREATE_BUTTON} to="/admin/beta-courses/new">
        <Plus className="size-4" aria-hidden />
        <span className="sr-only sm:not-sr-only">{t("adminCoursesView.button.createNew")}</span>
      </Link>
    </Button>
  );
}
