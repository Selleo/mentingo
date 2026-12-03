import { Link } from "@remix-run/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";

type CreateCourseButtonProps = {
  testId: string;
};

/** "Create new" course button shared by the courses catalogue and the courses table. */
export function CreateCourseButton({ testId }: CreateCourseButtonProps) {
  const { t } = useTranslation();

  return (
    <Button asChild variant="primary" className="gap-2">
      <Link data-testid={testId} to="/admin/beta-courses/new">
        <Plus className="size-4" aria-hidden />
        {t("adminCoursesView.button.createNew")}
      </Link>
    </Button>
  );
}
