import { useLocation, useParams } from "@remix-run/react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { useCertificates } from "~/api/queries/useCertificates";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { cn } from "~/lib/utils";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { formatCertificateDate } from "~/utils/formatCertificateDate";

import { PROFILE_CARD_CLASS_NAME, PROFILE_SECTION_TITLE_CLASS_NAME } from "../profile.styles";

import { default as CertificateComponent } from "./Certificate";
import { CERTIFICATES_SECTION_ID } from "./certificates.constants";

interface CertificatesProps {
  canDownload: boolean;
  onOpenCertificatePreview?: (data: {
    studentName: string;
    courseName: string;
    completionDate: string;
    expiryDate?: string;
  }) => void;
}

const SECTION_CLASS_NAME = "flex flex-col gap-mds-16";
const Certificates = ({ canDownload, onOpenCertificatePreview }: CertificatesProps) => {
  const { id = "" } = useParams();
  const { t } = useTranslation();

  const { language } = useLanguageStore();

  const { data: certificates, isLoading, error } = useCertificates({ userId: id, language });
  const { data: globalSettings } = useGlobalSettings();
  const { hash } = useLocation();

  // Links such as "Download certificates" in the catalogue land here; the section only has its
  // final height once the certificates load, so scroll to it then.
  useEffect(() => {
    if (isLoading || hash !== `#${CERTIFICATES_SECTION_ID}`) return;

    document
      .getElementById(CERTIFICATES_SECTION_ID)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash, isLoading]);

  const sectionHeader = (
    <header className="flex flex-col gap-mds-4">
      <h2 className={PROFILE_SECTION_TITLE_CLASS_NAME}>{t("studentCertificateView.header")}</h2>
      <p className="text-sm text-mds-text-muted">{t("profileView.certificatesDescription")}</p>
    </header>
  );

  const renderMessage = (message: string, isError = false) => (
    <section id={CERTIFICATES_SECTION_ID} className={SECTION_CLASS_NAME}>
      {sectionHeader}
      <p
        className={cn(
          PROFILE_CARD_CLASS_NAME,
          "p-mds-24 text-sm",
          isError ? "text-mds-text-error" : "text-mds-text-muted",
        )}
      >
        {message}
      </p>
    </section>
  );

  if (isLoading) return renderMessage(t("studentCertificateView.informations.loading"));

  if (error) return renderMessage(t("studentCertificateView.informations.failedToLoad"), true);

  if (!certificates || certificates.length === 0) {
    return renderMessage(t("studentCertificateView.informations.noCertificates"));
  }

  return (
    <section id={CERTIFICATES_SECTION_ID} className={SECTION_CLASS_NAME}>
      {sectionHeader}
      <div className="grid gap-mds-16 sm:grid-cols-2 xl:grid-cols-3">
        {certificates.map((certificate) => {
          const completionDate = certificate.completionDate || certificate.createdAt;
          const formattedDate = formatCertificateDate(completionDate);
          const formattedExpiryDate = formatCertificateDate(certificate.expiresAt);

          return (
            <CertificateComponent
              key={certificate.id}
              courseName={certificate.courseTitle || ""}
              courseExpiryDate={formattedExpiryDate || undefined}
              certData={certificate}
              courseCompletionDate={formattedDate}
              onOpenCertificatePreview={onOpenCertificatePreview}
              backgroundImageUrl={globalSettings?.certificateBackgroundImage}
              platformLogo={globalSettings?.platformLogoS3Key}
              canDownload={canDownload}
            />
          );
        })}
      </div>
    </section>
  );
};

export default Certificates;
