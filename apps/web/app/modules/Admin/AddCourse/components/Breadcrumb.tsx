import { useNavigate } from "@remix-run/react";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "~/components/ui/breadcrumb";
import { Button } from "~/components/ui/button";
import { COURSES_TABLE_PATH } from "~/modules/Courses/utils/coursesView";

type BreadcrumbProps = {
  backTo?: string;
  currentLabel?: string;
  backButtonTestId?: string;
};

const Breadcrumb = ({
  backTo = COURSES_TABLE_PATH,
  currentLabel,
  backButtonTestId,
}: BreadcrumbProps) => {
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <BreadcrumbList>
      <BreadcrumbItem>
        <BreadcrumbLink className="body-base-md cursor-pointer text-primary-800">
          <Button
            variant="outline"
            onClick={() => navigate(backTo)}
            className="mr-2 w-min gap-2"
            data-testid={backButtonTestId}
          >
            <ArrowLeft className="size-4 shrink-0" aria-hidden />
            {t("adminCourseView.settings.breadcrumbs.back")}
          </Button>
        </BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbLink className="text-neutral-850 body-base-md hover:text-neutral-850">
          {t("adminCourseView.settings.breadcrumbs.myCourses")}
        </BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbSeparator />
      <BreadcrumbItem className="body-base-md text-neutral-950">
        {t("adminCourseView.settings.breadcrumbs.createNew")}
      </BreadcrumbItem>
      {currentLabel && (
        <>
          <BreadcrumbSeparator />
          <BreadcrumbItem className="body-base-md text-neutral-950">{currentLabel}</BreadcrumbItem>
        </>
      )}
    </BreadcrumbList>
  );
};

export default Breadcrumb;
