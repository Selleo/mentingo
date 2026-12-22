import { Navigate, useParams } from "@remix-run/react";
import { OnboardingPages, PERMISSIONS } from "@repo/shared";
import { format } from "date-fns";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { useCurrentUser } from "~/api/queries";
import { useCertificates } from "~/api/queries/useCertificates";
import { useGlobalSettings } from "~/api/queries/useGlobalSettings";
import { useUserDetails } from "~/api/queries/useUserDetails";
import { PageWrapper } from "~/components/PageWrapper";
import { usePermissions } from "~/hooks/usePermissions";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { copyToClipboard } from "~/utils/copyToClipboard";
import { getPrimarySystemRoleLabel } from "~/utils/getSystemRoleLabel";
import { setPageTitle } from "~/utils/setPageTitle";

import { LOGIN_REDIRECT_URL } from "../Auth/constants";
import Loader from "../common/Loader/Loader";
import { ProfileAchievements } from "../Gamification/ProfileAchievements";
import { useTourSetup } from "../Onboarding/hooks/useTourSetup";
import { studentProfileSteps } from "../Onboarding/routes/student";

import { CertificatePreviewModal } from "./Certificates/CertificatePreviewModal";
import Certificates from "./Certificates/Certificates";
import { ProfileHeader } from "./components/ProfileHeader";
import { ProfileLearningHistory } from "./components/ProfileLearningHistory";
import { ProfileSettingsLinks } from "./components/ProfileSettingsLinks";
import { ProfileStats } from "./components/ProfileStats";

import type { MetaFunction } from "@remix-run/react";
import type { CurrentUserResponse } from "~/api/generated-api";
import type { CertificateType } from "~/types/certificate";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.profile");

export default function ProfilePage() {
  const { data: currentUser } = useCurrentUser();

  if (currentUser?.isSupportMode) return <Navigate to={LOGIN_REDIRECT_URL} replace />;

  return <ProfilePageContent currentUser={currentUser} />;
}

type ProfilePageContentProps = {
  currentUser?: CurrentUserResponse["data"];
};

function ProfilePageContent({ currentUser }: ProfilePageContentProps) {
  const { t } = useTranslation();
  const { id = "" } = useParams();
  const { language } = useLanguageStore();

  const { hasAccess: canUpdateLearningProgress } = usePermissions({
    required: PERMISSIONS.LEARNING_PROGRESS_UPDATE,
  });
  const { hasAccess: canManageCourses } = usePermissions({
    required: [PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN],
  });
  const { hasAccess: canUpdateOwnAccount } = usePermissions({
    required: PERMISSIONS.ACCOUNT_UPDATE_SELF,
  });
  const { data: userDetails, error } = useUserDetails(id);
  const { data: globalSettings } = useGlobalSettings();
  const { data: certificates = [] } = useCertificates({ userId: id, language });

  const isProfileOwner = currentUser?.id === userDetails?.id;

  const steps = useMemo(
    () => (canUpdateLearningProgress && isProfileOwner ? studentProfileSteps(t) : []),
    [t, canUpdateLearningProgress, isProfileOwner],
  );

  useTourSetup({
    steps,
    isLoading: !userDetails,
    hasCompletedTour: currentUser?.onboardingStatus?.profile,
    page: OnboardingPages.PROFILE,
  });

  const copyLinkToClipboard = () =>
    copyToClipboard(
      `${window.location.origin}/profile/${id}`,
      t("contentCreatorView.toast.profileLinkCopied"),
      t("contentCreatorView.toast.profileLinkCopyError"),
    );

  const [certificatePreview, setCertificatePreview] = useState<{
    isOpen: boolean;
    completionDate: string;
    expiryDate?: string;
    certData?: CertificateType;
  }>({
    isOpen: false,
    completionDate: "",
    expiryDate: undefined,
    certData: undefined,
  });

  const formattedCompletionDate = useMemo(() => {
    const raw = certificatePreview.completionDate?.trim();
    if (!raw) return "";

    if (/^\d{2}\.\d{2}\.\d{4}$/.test(raw)) return raw;

    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      return format(parsed, "dd.MM.yyyy");
    }

    return raw;
  }, [certificatePreview.completionDate]);

  const handleOpenCertificatePreview = (data: {
    completionDate: string;
    expiryDate?: string;
    certData?: CertificateType;
  }) => {
    setCertificatePreview({ isOpen: true, ...data });
  };

  const handleCloseCertificatePreview = () => {
    setCertificatePreview((previous) => ({ ...previous, isOpen: false }));
  };

  if (error) return <Navigate to="/" />;

  if (!userDetails)
    return (
      <div className="grid h-full w-full place-items-center">
        <Loader />
      </div>
    );

  const roleLabel = isProfileOwner
    ? getPrimarySystemRoleLabel(currentUser?.roleSlugs ?? [], t)
    : null;

  return (
    <PageWrapper
      role="main"
      breadcrumbs={[
        { href: `/profile/${id}`, title: `${userDetails.firstName} ${userDetails.lastName}` },
      ]}
    >
      <CertificatePreviewModal
        open={certificatePreview.isOpen}
        onOpenChange={(isOpen) => {
          if (!isOpen) handleCloseCertificatePreview();
        }}
        certificateId={certificatePreview.certData?.id}
        courseVersion={certificatePreview.certData?.courseVersionNumber}
        studentName={certificatePreview.certData?.fullName || ""}
        courseName={certificatePreview.certData?.courseTitle || ""}
        completionDate={formattedCompletionDate}
        expiryDate={certificatePreview.expiryDate}
        platformLogo={globalSettings?.platformLogoS3Key}
        certificateBackgroundImageUrl={globalSettings?.certificateBackgroundImage || null}
        certificateSignatureUrl={certificatePreview.certData?.certificateSignatureUrl || null}
        initialColor={certificatePreview.certData?.certificateFontColor || null}
        showDownloadButton={isProfileOwner}
        showShareButton={Boolean(certificatePreview.certData?.id)}
      />
      <div className="flex flex-col gap-mds-24">
        <ProfileHeader
          userDetails={userDetails}
          roleLabel={roleLabel}
          showContactDetails={canManageCourses}
          canEditProfile={isProfileOwner && canUpdateOwnAccount}
          onShare={copyLinkToClipboard}
        />
        {isProfileOwner && <ProfileSettingsLinks />}
        {isProfileOwner && (
          <>
            <ProfileStats certificateCount={certificates.length} />
            <div className="grid gap-mds-24 lg:grid-cols-2">
              <ProfileAchievements userId={id} />
              <ProfileLearningHistory />
            </div>
          </>
        )}
        <Certificates
          canDownload={isProfileOwner}
          onOpenCertificatePreview={handleOpenCertificatePreview}
        />
      </div>
    </PageWrapper>
  );
}
