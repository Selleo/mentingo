import { COURSE_ORIGIN_TYPES } from "@repo/shared";
import { ChevronDown, Settings } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useUpdateCourse } from "~/api/mutations/admin/useUpdateCourse";
import { useUpdateHasCertificate } from "~/api/mutations/useUpdateHasCertificate";
import { useCategories } from "~/api/queries/useCategories";
import { Button } from "~/components/ui/button";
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
import { CourseLanguagePanel } from "../CourseOverview/CourseLanguagePanel";

import CertificateModal from "./CertificateModal";
import { detailsActionLinkClassName } from "./CourseDetailsRow";
import { CourseStatusSetting } from "./CourseStatusSetting";
import DeadlineModal from "./DeadlineModal";
import { useCourseDeadlineSettings } from "./useCourseDeadlineSettings";

import type { SupportedLanguages } from "@repo/shared";
import type { ReactNode } from "react";
import type { GetCourseResponse } from "~/api/generated-api";

type CourseSettingsCardProps = {
  idOrSlug: string;
  language: SupportedLanguages;
  onLanguageChange: (language: SupportedLanguages) => void;
  setOpenGenerateTranslationModal: (open: boolean) => void;
};

/** Editors of their own (not shared) course get the settings card; shared courses keep metadata read-only. */
export const shouldShowCourseSettingsCard = ({
  isAdminExperience,
  originType,
}: {
  isAdminExperience: boolean;
  originType: GetCourseResponse["data"]["originType"];
}) => isAdminExperience && originType !== COURSE_ORIGIN_TYPES.EXPORTED;

const LANGUAGE_SELECT_ID = "course-settings-card-language";
const CATEGORY_SELECT_ID = "course-settings-card-category";
const MORE_SETTINGS_ID = "course-settings-card-more";

/** Inline course settings for editors, at the top of the course page's side column. */
export function CourseSettingsCard(props: CourseSettingsCardProps) {
  const { course, isAdminExperience } = useCourseAccessProvider();

  if (!shouldShowCourseSettingsCard({ isAdminExperience, originType: course.originType })) {
    return null;
  }

  return <CourseSettingsCardContent {...props} />;
}

function CourseSettingsCardContent({
  idOrSlug,
  language,
  onLanguageChange,
  setOpenGenerateTranslationModal,
}: CourseSettingsCardProps) {
  const { t, i18n } = useTranslation();
  const { course } = useCourseAccessProvider();
  const [showCertificateModal, setShowCertificateModal] = useState(false);
  const [showMoreSettings, setShowMoreSettings] = useState(false);

  const { data: categories = [] } = useCategories({ language });
  const { mutateAsync: updateCourse, isPending: isUpdatingCourse } = useUpdateCourse();
  const { mutate: updateHasCertificate, isPending: isUpdatingCertificate } =
    useUpdateHasCertificate();

  const deadlineSettings = useCourseDeadlineSettings(language);
  const formattedDeadline = deadlineSettings.deadlineDueDate
    ? new Date(deadlineSettings.deadlineDueDate).toLocaleDateString(i18n.language)
    : null;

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
    }).catch(() => {});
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

      <CourseStatusSetting
        courseId={course.id}
        idOrSlug={idOrSlug}
        language={language}
        status={course.status}
      />

      <div className="flex flex-col gap-y-mds-4">
        <Label htmlFor={LANGUAGE_SELECT_ID} className="text-sm font-bold text-mds-text">
          {t("modernCourseView.settingsCard.language")}
        </Label>
        <CourseLanguagePanel
          language={language}
          onLanguageChange={onLanguageChange}
          setOpenGenerateTranslationModal={setOpenGenerateTranslationModal}
          selectId={LANGUAGE_SELECT_ID}
        />
      </div>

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
        <div className="flex flex-col divide-y divide-mds-border">
          {deadlineSettings.canManageDeadlines && (
            <SettingsRow
              label={t("modernCourseView.settingsCard.deadline")}
              configureLabel={t("modernCourseView.settingsCard.configure")}
              configureTestId={COURSE_SETTINGS_HANDLES.DEADLINE_CONFIGURE_BUTTON}
              onConfigure={deadlineSettings.openModal}
            >
              {formattedDeadline ? (
                <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                  <span className="text-sm font-bold text-mds-text">{formattedDeadline}</span>
                  <span className="text-xs text-mds-text-muted">
                    {t("modernCourseView.settingsCard.nearestDeadline")}
                  </span>
                </span>
              ) : (
                <span className="shrink-0 text-right text-sm text-mds-text-muted">
                  {t("modernCourseView.settingsCard.noDeadline")}
                </span>
              )}
            </SettingsRow>
          )}

          <SettingsRow
            label={t("modernCourseView.settingsCard.certificate")}
            description={t("modernCourseView.settingsCard.certificateDescription")}
            configureLabel={t("modernCourseView.settingsCard.configure")}
            configureTestId={COURSE_SETTINGS_HANDLES.CERTIFICATE_CONFIGURE_BUTTON}
            onConfigure={() => setShowCertificateModal(true)}
          >
            <Switch
              size="sm"
              data-testid={COURSE_SETTINGS_HANDLES.SETTINGS_CARD_CERTIFICATE_SWITCH}
              checked={hasCertificate}
              onCheckedChange={toggleCertificate}
              disabled={isUpdatingCertificate}
              aria-label={t("modernCourseView.settingsCard.certificate")}
            />
          </SettingsRow>

          {showMoreSettings && (
            <div id={MORE_SETTINGS_ID}>
              <CourseSettingsSwitches
                courseId={course.id}
                courseType={course.courseType}
                variant="rows"
              />
            </div>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={showMoreSettings}
          aria-controls={MORE_SETTINGS_ID}
          data-testid={COURSE_SETTINGS_HANDLES.SETTINGS_CARD_MORE_TOGGLE}
          onClick={() => setShowMoreSettings((isShown) => !isShown)}
          className="group/more -mt-mds-4 gap-x-mds-4 self-center"
        >
          {showMoreSettings
            ? t("modernCourseView.settingsCard.lessSettings")
            : t("modernCourseView.settingsCard.moreSettings")}
          <ChevronDown
            aria-hidden
            className="size-4 transition-transform duration-mds-control group-aria-expanded/more:rotate-180"
          />
        </Button>
      </div>

      {deadlineSettings.isModalOpen && <DeadlineModal {...deadlineSettings.modalProps} />}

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

type SettingsRowProps = {
  label: string;
  description?: string;
  configureLabel: string;
  configureTestId: string;
  onConfigure: () => void;
  /** Control on the right, e.g. a switch. */
  children?: ReactNode;
};

function SettingsRow({
  label,
  description,
  configureLabel,
  configureTestId,
  onConfigure,
  children,
}: SettingsRowProps) {
  return (
    <div className="flex items-start justify-between gap-x-mds-16 py-mds-12">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm font-bold text-mds-text">{label}</p>
        {description && <p className="text-xs text-mds-text-muted">{description}</p>}
        <button
          type="button"
          data-testid={configureTestId}
          onClick={onConfigure}
          className={detailsActionLinkClassName}
        >
          {configureLabel}
        </button>
      </div>
      {children}
    </div>
  );
}
