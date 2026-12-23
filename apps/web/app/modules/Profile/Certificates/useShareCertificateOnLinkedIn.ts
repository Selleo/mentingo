import { match } from "ts-pattern";

import { useCreateCertificateShareLink } from "~/api/mutations/useCreateCertificateShareLink";
import { useCreateLearningPathCertificateShareLink } from "~/api/mutations/useCreateLearningPathCertificateShareLink";

import { CERTIFICATE_KIND } from "./certificateKind";

import type { CertificateKind } from "./certificateKind";
import type { CreateCertificateShareLinkBody } from "~/api/generated-api";

/** Creates a public share link and opens it on LinkedIn; the mutations report failures in a toast. */
export const useShareCertificateOnLinkedIn = (
  certificateKind: CertificateKind = CERTIFICATE_KIND.COURSE,
) => {
  const { mutate: createCourseShareLink, isPending: isPreparingCourseShare } =
    useCreateCertificateShareLink();
  const { mutate: createLearningPathShareLink, isPending: isPreparingLearningPathShare } =
    useCreateLearningPathCertificateShareLink();
  const isPreparingShare = isPreparingCourseShare || isPreparingLearningPathShare;

  const shareCertificateOnLinkedIn = (certificate: CreateCertificateShareLinkBody) => {
    if (isPreparingShare) return;

    const createShareLink = match(certificateKind)
      .with(CERTIFICATE_KIND.LEARNING_PATH, () => createLearningPathShareLink)
      .with(CERTIFICATE_KIND.COURSE, () => createCourseShareLink)
      .exhaustive();

    createShareLink(certificate, {
      onSuccess: ({ linkedinShareUrl }) => {
        window.open(linkedinShareUrl, "_blank", "noopener,noreferrer");
      },
    });
  };

  return { shareCertificateOnLinkedIn, isPreparingShare };
};
