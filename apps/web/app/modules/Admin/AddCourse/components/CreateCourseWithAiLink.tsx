import { Link } from "@remix-run/react";
import { Sparkles } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { DrawerTrigger } from "~/components/ui/drawer";

import { AI_COURSE_CREATION_PATH } from "../utils/addCourseOrigin";

export function CreateCourseWithAiLink({
  to = AI_COURSE_CREATION_PATH,
  testId,
  drawerTrigger = false,
}: {
  to?: string;
  testId?: string;
  drawerTrigger?: boolean;
}) {
  const { t } = useTranslation();
  const descriptionId = useId();
  const link = (
    <Button asChild variant="primary" className="gap-2">
      <Link to={to} data-testid={testId} aria-describedby={descriptionId}>
        <Sparkles aria-hidden className="size-4" />
        {t("adminCourseTypeSelector.ai.title")}
      </Link>
    </Button>
  );
  return (
    <>
      {drawerTrigger ? <DrawerTrigger asChild>{link}</DrawerTrigger> : link}
      <span id={descriptionId} className="sr-only">
        {t("adminCourseTypeSelector.ai.description")}
      </span>
    </>
  );
}
