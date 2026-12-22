import { Link } from "@remix-run/react";
import { Bell, ChevronRight, LockKeyhole, LogOut, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useLogoutUser } from "~/api/mutations";
import { cn } from "~/lib/utils";
import { SETTINGS_TAB_QUERY_PARAM, SETTINGS_TABS } from "~/modules/Dashboard/Settings/constants";
import { useNotificationSettingsAvailability } from "~/modules/Dashboard/Settings/hooks/useNotificationSettingsAvailability";

import { PROFILE_CARD_CLASS_NAME } from "../profile.styles";

const ROW_CLASS_NAME = "flex w-full items-center gap-mds-12 px-mds-16 py-mds-12 text-left";
const ICON_CLASS_NAME =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700";

/** Shortcuts to the account settings, shown on small screens where the account menu is hidden. */
export const ProfileSettingsLinks = () => {
  const { t } = useTranslation();
  const { mutate: logout } = useLogoutUser();
  const { hasNotificationSettings } = useNotificationSettingsAvailability();

  const settingsLinks = [
    {
      tab: SETTINGS_TABS.ACCOUNT,
      icon: UserRound,
      label: t("settings.tabs.account"),
      description: t("profileView.settingsLinks.account"),
    },
    ...(hasNotificationSettings
      ? [
          {
            tab: SETTINGS_TABS.NOTIFICATIONS,
            icon: Bell,
            label: t("settings.tabs.notifications"),
            description: t("profileView.settingsLinks.notifications"),
          },
        ]
      : []),
    {
      tab: SETTINGS_TABS.SECURITY,
      icon: LockKeyhole,
      label: t("settings.tabs.security"),
      description: t("profileView.settingsLinks.security"),
    },
  ];

  return (
    <nav
      aria-label={t("profileView.settingsLinks.title")}
      className={cn(PROFILE_CARD_CLASS_NAME, "lg:hidden")}
    >
      <ul className="flex flex-col divide-y divide-mds-border">
        {settingsLinks.map(({ tab, icon: LinkIcon, label, description }) => (
          <li key={tab}>
            <Link to={`/settings?${SETTINGS_TAB_QUERY_PARAM}=${tab}`} className={ROW_CLASS_NAME}>
              <span className={ICON_CLASS_NAME}>
                <LinkIcon className="size-4" aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-semibold text-mds-text">{label}</span>
                <span className="text-xs text-mds-text-muted">{description}</span>
              </span>
              <ChevronRight className="size-4 text-mds-text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
        <li>
          <button type="button" className={ROW_CLASS_NAME} onClick={() => logout()}>
            <span className={cn(ICON_CLASS_NAME, "bg-error-50 text-error-700")}>
              <LogOut className="size-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-error-700">
              {t("navigationSideBar.logout")}
            </span>
          </button>
        </li>
      </ul>
    </nav>
  );
};
