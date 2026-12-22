import { Download, Share2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useCreateCertificateShareLink } from "~/api/mutations/useCreateCertificateShareLink";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { PROFILE_CARD_CLASS_NAME } from "../profile.styles";

import CertificateContent from "./CertificateContent";
import { getCertificateColorTheme } from "./certificateTheme";
import useCertificatePDF from "./useCertificatePDF";

import type { CertificateType } from "~/types/certificate";

interface CertificateProps {
  courseName: string;
  courseCompletionDate: string;
  courseExpiryDate?: string;
  certData: CertificateType;
  platformLogo?: string | null;
  backgroundImageUrl?: string | null;
  canDownload: boolean;
  onOpenCertificatePreview?: (data: {
    studentName: string;
    courseName: string;
    completionDate: string;
    expiryDate?: string;
    certData?: CertificateType;
  }) => void;
}

const ACTION_CLASS_NAME = "size-10 shrink-0 text-mds-text-secondary hover:text-mds-text";

const Certificate = ({
  courseName,
  courseCompletionDate,
  courseExpiryDate,
  certData,
  platformLogo,
  backgroundImageUrl,
  canDownload,
  onOpenCertificatePreview,
}: CertificateProps) => {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const { downloadCertificatePdf, isPreparingDownload } = useCertificatePDF();
  const { mutateAsync: createShareLink, isPending: isPreparingShare } =
    useCreateCertificateShareLink();

  const openPreview = () =>
    onOpenCertificatePreview?.({
      studentName: certData.fullName || "",
      courseName: certData.courseTitle || courseName,
      completionDate: courseCompletionDate,
      expiryDate: courseExpiryDate,
      certData,
    });

  const shareOnLinkedIn = async () => {
    const { linkedinShareUrl } = await createShareLink({ certificateId: certData.id, language });
    window.open(linkedinShareUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <article className={cn(PROFILE_CARD_CLASS_NAME, "flex flex-col gap-mds-16 p-mds-16")}>
      <button
        type="button"
        onClick={openPreview}
        aria-label={`${t("studentCertificateView.button.preview")}: ${courseName}`}
        className="overflow-hidden rounded-mds-field border border-mds-border transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        <span className="pointer-events-none block" aria-hidden="true">
          <CertificateContent
            studentName={certData.fullName || ""}
            courseName={courseName}
            completionDate={courseCompletionDate}
            expiryDate={courseExpiryDate}
            isModal
            platformLogo={platformLogo}
            backgroundImageUrl={backgroundImageUrl}
            signatureImageUrl={certData.certificateSignatureUrl}
            lang={language}
            colorTheme={getCertificateColorTheme(certData.certificateFontColor)}
            certificateId={certData.id}
            courseVersion={certData.courseVersionNumber}
          />
        </span>
      </button>
      <div className="flex items-center gap-mds-12">
        <div className="flex min-w-0 flex-1 flex-col gap-mds-4">
          <h3 className="line-clamp-2 font-mds-display text-base font-semibold text-mds-text">
            {courseName}
          </h3>
          <p className="text-xs text-mds-text-muted">
            {t("profileView.certificateIssued", { date: courseCompletionDate })}
            {" · "}
            {courseExpiryDate
              ? t("profileView.certificateValidUntil", { date: courseExpiryDate })
              : t("profileView.certificateNoExpiry")}
          </p>
        </div>
        {canDownload && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className={ACTION_CLASS_NAME}
            disabled={isPreparingDownload}
            aria-label={t("studentCertificateView.button.download")}
            title={t("studentCertificateView.button.download")}
            onClick={() => downloadCertificatePdf({ certificateId: certData.id, lang: language })}
          >
            <Download className="size-4" aria-hidden="true" />
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={ACTION_CLASS_NAME}
          disabled={isPreparingShare}
          aria-label={t("studentCertificateView.button.shareLinkedIn")}
          title={t("studentCertificateView.button.shareLinkedIn")}
          onClick={shareOnLinkedIn}
        >
          <Share2 className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </article>
  );
};

export default Certificate;
