import { useTranslation } from "react-i18next";

import { CertificateIcon } from "./certificateIcon";
import { CourseDetailsRow } from "./CourseDetailsRow";

import type { TFunction } from "i18next";

type CertificateStatCardProps = {
  completionDate?: string;
  expiryDate?: string;
  hasCertificate: boolean;
  isAdminExperience: boolean;
  isCertificateAvailable?: boolean;
  /** Opens the certificate settings or preview; without it the row is read-only. */
  onOpen?: () => void;
};

const getCertificateStatusLabel = (
  isAdminExperience: boolean,
  hasCertificate: boolean,
  t: TFunction,
) => {
  if (!isAdminExperience) return t("modernCourseView.stats.notIssuedYet");
  return hasCertificate
    ? t("modernCourseView.common.enabled")
    : t("modernCourseView.common.disabled");
};

/** Certificate row of the course details card: admins open its settings, learners the issued certificate. */
export default function CertificateStatCard({
  completionDate,
  expiryDate,
  hasCertificate,
  isAdminExperience,
  isCertificateAvailable = false,
  onOpen,
}: CertificateStatCardProps) {
  const { t } = useTranslation();
  // Admins open the settings by clicking the row; learners open their issued certificate from the
  // "Show certificate" link under the label.
  const showCertificateAction =
    !isAdminExperience && isCertificateAvailable && onOpen
      ? { label: t("modernCourseView.stats.showCertificate"), onClick: onOpen }
      : undefined;

  const value =
    isCertificateAvailable && completionDate ? (
      <dl className="flex flex-col items-end">
        <div className="flex gap-x-mds-4">
          <dt className="font-normal text-mds-text-muted">
            {t("modernCourseView.stats.certificateDate")}
          </dt>
          <dd>{completionDate}</dd>
        </div>
        {expiryDate && (
          <div className="flex gap-x-mds-4">
            <dt className="font-normal text-mds-text-muted">
              {t("modernCourseView.stats.certificateExpiry")}
            </dt>
            <dd>{expiryDate}</dd>
          </div>
        )}
      </dl>
    ) : (
      getCertificateStatusLabel(isAdminExperience, hasCertificate, t)
    );

  return (
    <CourseDetailsRow
      Icon={CertificateIcon}
      label={t("modernCourseView.stats.certificate")}
      value={value}
      onClick={isAdminExperience ? onOpen : undefined}
      action={showCertificateAction}
      isMuted={isAdminExperience && !hasCertificate}
    />
  );
}
