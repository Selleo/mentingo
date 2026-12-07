import { COURSE_ORIGIN_TYPES } from "@repo/shared";
import { Settings } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useUpdateCourse } from "~/api/mutations/admin/useUpdateCourse";
import { useUpdateHasCertificate } from "~/api/mutations/useUpdateHasCertificate";
import { useCategories } from "~/api/queries/useCategories";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { CourseSettingsSwitches } from "~/modules/Admin/EditCourse/CourseSettings/components/CourseSettingsSwitches";

import { COURSE_SETTINGS_HANDLES } from "../../../../../e2e/data/courses/handles";
import { useCourseAccessProvider } from "../../context/CourseAccessProvider";

import CertificateModal from "./CertificateModal";

import type { SupportedLanguages } from "@repo/shared";
import type { GetCourseResponse } from "~/api/generated-api";

type CourseSettingsCardProps = {
  idOrSlug: string;
  language: SupportedLanguages;
};

/** Editors of their own (not shared) course get the settings card; shared courses keep metadata read-only. */
export const shouldShowCourseSettingsCard = ({
  isAdminExperience,
  originType,
}: {
  isAdminExperience: boolean;
  originType: GetCourseResponse["data"]["originType"];
}) => isAdminExperience && originType !== COURSE_ORIGIN_TYPES.EXPORTED;

const CATEGORY_SELECT_ID = "course-settings-card-category";

/** Inline course settings for editors, at the top of the course page's side column. */
export function CourseSettingsCard(props: CourseSettingsCardProps) {
  const { course, isAdminExperience } = useCourseAccessProvider();

  if (!shouldShowCourseSettingsCard({ isAdminExperience, originType: course.originType })) {
    return null;
  }

  return <CourseSettingsCardContent {...props} />;
}

function CourseSettingsCardContent({ idOrSlug, language }: CourseSettingsCardProps) {
  const { t } = useTranslation();
  const { course } = useCourseAccessProvider();
  const [showCertificateModal, setShowCertificateModal] = useState(false);

  const { data: categories = [] } = useCategories({ language });
  const { mutateAsync: updateCourse, isPending: isUpdatingCourse } = useUpdateCourse();
  const { mutate: updateHasCertificate, isPending: isUpdatingCertificate } =
    useUpdateHasCertificate();

  const hasCertificate = Boolean(course.hasCertificate);
  const selectedCategoryId = categories.some((category) => category.id === course.categoryId)
    ? course.categoryId
    : undefined;

  const changeCategory = async (nextCategoryId: string) => {
    if (nextCategoryId === course.categoryId) return;

    const nextCategoryTitle =
      categories.find((category) => category.id === nextCategoryId)?.title ?? course.category;

    await updateCourse({
      courseId: course.id,
      data: { categoryId: nextCategoryId, language },
      courseOverviewCache: { categoryTitle: nextCategoryTitle, idOrSlug, language },
    });
  };

  const toggleCertificate = (enabled: boolean) => {
    updateHasCertificate({ courseId: course.id, data: { hasCertificate: enabled } });
  };

  return (
    <section
      data-testid={COURSE_SETTINGS_HANDLES.SETTINGS_CARD}
      className="flex flex-col gap-y-mds-16 rounded-mds-card border border-mds-border bg-mds-bg-surface p-5"
    >
      <h3 className="flex items-center gap-x-mds-8 text-base font-bold text-mds-text">
        <Settings aria-hidden className="size-mds-icon-md text-mds-text-muted" />
        {t("modernCourseView.settingsCard.title")}
      </h3>

      <div className="flex flex-col gap-y-mds-4">
        <Label htmlFor={CATEGORY_SELECT_ID} className="text-sm font-bold text-mds-text">
          {t("modernCourseView.settingsCard.category")}
        </Label>
        <Select
          value={selectedCategoryId}
          disabled={isUpdatingCourse}
          onValueChange={(nextCategoryId) => {
            void changeCategory(nextCategoryId);
          }}
        >
          <SelectTrigger
            size="sm"
            id={CATEGORY_SELECT_ID}
            data-testid={COURSE_SETTINGS_HANDLES.SETTINGS_CARD_CATEGORY_SELECT}
          >
            <SelectValue placeholder={course.category} />
          </SelectTrigger>
          <SelectContent>
            {categories.map((category) => (
              <SelectItem
                key={category.id}
                value={category.id}
                data-testid={COURSE_SETTINGS_HANDLES.categoryOption(category.title)}
              >
                {category.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col">
        <div className="flex items-center justify-between gap-x-mds-16 border-b border-mds-border py-mds-12">
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-sm font-bold text-mds-text">
              {t("modernCourseView.settingsCard.certificate")}
            </p>
            <p className="text-xs text-mds-text-muted">
              {t("modernCourseView.settingsCard.certificateDescription")}
            </p>
            <button
              type="button"
              data-testid={COURSE_SETTINGS_HANDLES.CERTIFICATE_CONFIGURE_BUTTON}
              onClick={() => setShowCertificateModal(true)}
              className="self-start text-xs font-semibold text-primary-700 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
            >
              {t("modernCourseView.settingsCard.configureCertificate")}
            </button>
          </div>
          <Switch
            size="sm"
            data-testid={COURSE_SETTINGS_HANDLES.SETTINGS_CARD_CERTIFICATE_SWITCH}
            checked={hasCertificate}
            onCheckedChange={toggleCertificate}
            disabled={isUpdatingCertificate}
            aria-label={t("modernCourseView.settingsCard.certificate")}
          />
        </div>

        <CourseSettingsSwitches
          courseId={course.id}
          courseType={course.courseType}
          variant="rows"
        />
      </div>

      {showCertificateModal && (
        <CertificateModal
          courseTitle={course.title}
          hasCertificate={hasCertificate}
          onClose={() => setShowCertificateModal(false)}
        />
      )}
    </section>
  );
}
