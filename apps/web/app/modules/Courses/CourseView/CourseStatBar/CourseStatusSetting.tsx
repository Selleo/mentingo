import { COURSE_STATUSES } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { useUpdateCourse } from "~/api/mutations/admin/useUpdateCourse";
import { Icon } from "~/components/Icon";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import {
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "~/components/ui/tooltip";

import { COURSE_SETTINGS_HANDLES } from "../../../../../e2e/data/courses/handles";

import type { CourseStatus, SupportedLanguages } from "@repo/shared";

type CourseStatusSettingProps = {
  courseId: string;
  idOrSlug: string;
  language: SupportedLanguages;
  status: CourseStatus;
};

const STATUS_SELECT_ID = "course-settings-card-status";

const COURSE_STATUS_OPTIONS = [
  {
    status: COURSE_STATUSES.DRAFT,
    headerKey: "adminCourseView.status.draftHeader",
    bodyKey: "adminCourseView.status.draftBody",
  },
  {
    status: COURSE_STATUSES.PRIVATE,
    headerKey: "adminCourseView.status.privateHeader",
    bodyKey: "adminCourseView.status.privateBody",
  },
  {
    status: COURSE_STATUSES.PUBLISHED,
    headerKey: "adminCourseView.status.publishedHeader",
    bodyKey: "adminCourseView.status.publishedBody",
  },
] as const;

const isCourseStatus = (value: string): value is CourseStatus =>
  COURSE_STATUS_OPTIONS.some((option) => option.status === value);

/** Course publication status picker in the course settings card; a change saves immediately. */
export function CourseStatusSetting({
  courseId,
  idOrSlug,
  language,
  status,
}: CourseStatusSettingProps) {
  const { t } = useTranslation();
  const { mutateAsync: updateCourse, isPending: isUpdatingCourse } = useUpdateCourse();

  const changeStatus = async (nextStatus: string) => {
    if (!isCourseStatus(nextStatus) || nextStatus === status) return;

    await updateCourse({
      courseId,
      data: { status: nextStatus, language },
      courseOverviewCache: { idOrSlug, language },
    }).catch(() => {});
  };

  return (
    <div className="flex flex-col gap-y-mds-4">
      <Label htmlFor={STATUS_SELECT_ID} className="text-sm font-bold text-mds-text">
        {t("adminCourseView.status.header")}
      </Label>
      <div className="flex items-center gap-2">
        <Select
          value={status}
          disabled={isUpdatingCourse}
          onValueChange={(nextStatus) => {
            void changeStatus(nextStatus);
          }}
        >
          <SelectTrigger
            size="sm"
            id={STATUS_SELECT_ID}
            className="w-full min-w-0"
            data-testid={COURSE_SETTINGS_HANDLES.SETTINGS_CARD_STATUS_SELECT}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COURSE_STATUS_OPTIONS.map((option) => (
              <SelectItem
                key={option.status}
                value={option.status}
                data-testid={COURSE_SETTINGS_HANDLES.statusOption(option.status)}
              >
                {t(option.headerKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <TooltipProvider delayDuration={0}>
          <Tooltip>
            <TooltipTrigger asChild>
              <span data-testid={COURSE_SETTINGS_HANDLES.SETTINGS_CARD_STATUS_INFO}>
                <Icon name="Info" className="h-auto w-5 cursor-default text-mds-text-muted" />
              </span>
            </TooltipTrigger>
            <TooltipContent
              side="top"
              align="end"
              className="flex max-w-xs flex-col gap-y-2 break-words rounded border-neutral-200 bg-white px-3 py-2 text-sm shadow-md"
            >
              {COURSE_STATUS_OPTIONS.map((option) => (
                <p key={option.status} className="text-neutral-950">
                  <span className="font-bold">{t(option.headerKey)}</span>
                  {" – "}
                  {t(option.bodyKey)}
                </p>
              ))}
              <TooltipArrow className="fill-white" />
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </div>
  );
}
