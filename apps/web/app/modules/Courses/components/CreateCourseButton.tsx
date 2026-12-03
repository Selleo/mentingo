import { Link } from "@remix-run/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

type CreateCourseButtonProps = {
  testId: string;
  /** Course creation path; carries the origin so creation's "back" returns to this view. */
  to: string;
  /** Outline when "Create with AI" sits next to it as the primary action. */
  variant?: "primary" | "outline";
  className?: string;
};

/** "Create new" course button shared by the courses catalogue and the courses table. */
export function CreateCourseButton({
  testId,
  to,
  variant = "primary",
  className,
}: CreateCourseButtonProps) {
  const { t } = useTranslation();

  return (
    <Button asChild variant={variant} className={cn("gap-2", className)}>
      <Link data-testid={testId} to={to}>
        <Plus className="size-4" aria-hidden />
        {t("adminCoursesView.button.createNew")}
      </Link>
    </Button>
  );
}
