import { Link } from "@remix-run/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";

type CreateCourseButtonProps = {
  testId: string;
  /** Course creation path; carries the origin so creation's "back" returns to this view. */
  to: string;
  /** Outline when "Create with AI" sits next to it as the primary action. */
  variant?: "primary" | "outline";
};

/** "Create new" course button shared by the courses catalogue and the courses table. */
export function CreateCourseButton({ testId, to, variant = "primary" }: CreateCourseButtonProps) {
  const { t } = useTranslation();

  return (
    <Button asChild variant={variant} className="gap-2">
      <Link data-testid={testId} to={to}>
        <Plus className="size-4" aria-hidden />
        {t("adminCoursesView.button.createNew")}
      </Link>
    </Button>
  );
}
