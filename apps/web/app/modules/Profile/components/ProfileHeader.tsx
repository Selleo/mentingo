import { Link } from "@remix-run/react";
import { Link2, Mail, Pencil, Phone } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { UserAvatar } from "~/components/UserProfile/UserAvatar";
import { cn } from "~/lib/utils";
import { SETTINGS_TAB_QUERY_PARAM, SETTINGS_TABS } from "~/modules/Dashboard/Settings/constants";

import { PROFILE_CARD_CLASS_NAME } from "../profile.styles";

import type { GetUserDetailsResponse } from "~/api/generated-api";

type ProfileHeaderProps = {
  userDetails: GetUserDetailsResponse["data"];
  roleLabel: string | null;
  showContactDetails: boolean;
  canEditProfile: boolean;
  canShareProfile: boolean;
  onShare: () => void;
};

const TAG_CLASS_NAME =
  "inline-flex items-center gap-mds-4 rounded-mds-pill border border-primary-200 px-mds-12 py-mds-4 text-xs font-medium text-primary-700";

export const ProfileHeader = ({
  userDetails,
  roleLabel,
  showContactDetails,
  canEditProfile,
  canShareProfile,
  onShare,
}: ProfileHeaderProps) => {
  const { t } = useTranslation();
  const fullName = `${userDetails.firstName ?? ""} ${userDetails.lastName ?? ""}`.trim();
  const contactEmail = showContactDetails ? userDetails.contactEmail : null;
  const contactPhone = showContactDetails ? userDetails.contactPhone : null;
  const description = showContactDetails ? userDetails.description : null;

  return (
    <section id="profile-card" className={cn(PROFILE_CARD_CLASS_NAME, "overflow-hidden")}>
      <div className="h-24 bg-primary-700" aria-hidden="true" />
      <div className="flex flex-col gap-mds-16 px-mds-24 pb-mds-24 md:flex-row md:items-start">
        <UserAvatar
          className="-mt-12 size-24 shrink-0 self-center border-4 border-mds-bg-surface md:self-start"
          userName={fullName}
          profilePictureUrl={userDetails.profilePictureUrl}
        />
        <div className="flex min-w-0 flex-1 flex-col items-center gap-mds-4 text-center md:items-start md:pt-mds-12 md:text-left">
          <h1
            className="font-mds-display text-2xl font-semibold text-mds-text"
            data-testid="username"
          >
            {fullName}
          </h1>
          {showContactDetails && userDetails.jobTitle && (
            <p className="text-sm text-mds-text-muted" data-testid="jobTitle">
              {userDetails.jobTitle}
            </p>
          )}
          {(roleLabel || contactEmail || contactPhone) && (
            <div className="mt-mds-8 flex flex-wrap justify-center gap-mds-8 md:justify-start">
              {roleLabel && (
                <span
                  className={cn(
                    TAG_CLASS_NAME,
                    "border-transparent bg-primary-100 text-primary-800",
                  )}
                >
                  {roleLabel}
                </span>
              )}
              {contactEmail && (
                <a href={`mailto:${contactEmail}`} className={TAG_CLASS_NAME}>
                  <Mail className="size-3.5" aria-hidden="true" />
                  <span data-testid="contactEmail">{contactEmail}</span>
                </a>
              )}
              {contactPhone && (
                <a href={`tel:${contactPhone}`} className={TAG_CLASS_NAME}>
                  <Phone className="size-3.5" aria-hidden="true" />
                  <span data-testid="contactPhone">{contactPhone}</span>
                </a>
              )}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-mds-12 empty:hidden md:flex md:pt-mds-12">
          {canEditProfile && (
            <Button asChild variant="outline">
              <Link to={`/settings?${SETTINGS_TAB_QUERY_PARAM}=${SETTINGS_TABS.ACCOUNT}`}>
                <Pencil className="mr-2 size-4" aria-hidden="true" />
                {t("profileView.editProfile")}
              </Link>
            </Button>
          )}
          {canShareProfile && (
            <Button onClick={onShare} className={cn({ "col-span-2": !canEditProfile })}>
              <Link2 className="mr-2 size-4" aria-hidden="true" />
              {t("contentCreatorView.button.share")}
            </Button>
          )}
        </div>
      </div>
      {description && (
        <div className="flex flex-col gap-mds-4 border-t border-mds-border px-mds-24 py-mds-16">
          <p className="text-sm font-semibold text-mds-text">
            {t("contentCreatorView.other.about")}
          </p>
          <p
            className="whitespace-pre-line text-sm text-mds-text-secondary"
            data-testid="description"
          >
            {description}
          </p>
        </div>
      )}
    </section>
  );
};
