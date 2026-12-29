import { Link } from "@remix-run/react";
import { Award } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useInfiniteCertificates } from "~/api/queries/useInfiniteCertificates";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { CERTIFICATES_SECTION_ID } from "~/modules/Profile/Certificates/certificates.constants";
import { formatCertificateDate } from "~/utils/formatCertificateDate";

const VISIBLE_CERTIFICATES = 5;

/** The person's newest certificates; each opens the certificates on their profile. */
export function UserCertificates({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const { data } = useInfiniteCertificates({ userId, language });

  if (!data) return null;

  return (
    <section className="flex flex-col gap-mds-12 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24">
      <h2 className="text-base font-bold text-mds-text">{t("studentCertificateView.header")}</h2>
      {data.certificates.length === 0 && (
        <p className="body-sm text-mds-text-muted">{t("adminUserView.noCertificates")}</p>
      )}
      <ul className="flex flex-col divide-y divide-mds-border empty:hidden">
        {data.certificates.slice(0, VISIBLE_CERTIFICATES).map((certificate) => (
          <li key={certificate.id}>
            <Link
              to={`/profile/${userId}#${CERTIFICATES_SECTION_ID}`}
              className="flex items-center gap-mds-12 py-mds-12 hover:text-primary-700"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-mds-field-sm bg-primary-50 text-primary-700">
                <Award className="size-4" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                  {certificate.courseTitle}
                </span>
                <span className="block text-xs text-mds-text-muted">
                  {formatCertificateDate(certificate.completionDate ?? certificate.createdAt)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
