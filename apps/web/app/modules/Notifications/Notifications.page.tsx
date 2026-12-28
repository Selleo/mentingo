import { Link } from "@remix-run/react";
import { Settings2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { PageWrapper } from "~/components/PageWrapper";
import { Button } from "~/components/ui/button";
import { SETTINGS_TAB_QUERY_PARAM, SETTINGS_TABS } from "~/modules/Dashboard/Settings/constants";
import { useNotificationSettingsAvailability } from "~/modules/Dashboard/Settings/hooks/useNotificationSettingsAvailability";
import { setPageTitle } from "~/utils/setPageTitle";

import { NOTIFICATIONS_POPOVER_VARIANT, NotificationsPopover } from "./components";
import { NOTIFICATIONS_HANDLES } from "./handles";

import type { MetaFunction } from "@remix-run/react";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.notifications");

export default function NotificationsPage() {
  const { t } = useTranslation();
  const { hasNotificationSettings } = useNotificationSettingsAvailability();

  return (
    <PageWrapper
      role="main"
      data-testid={NOTIFICATIONS_HANDLES.PAGE}
      breadcrumbs={[
        {
          title: t("notifications.title"),
          href: "/notifications",
        },
      ]}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-mds-24 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <NotificationsPopover variant={NOTIFICATIONS_POPOVER_VARIANT.PAGE} />
        {hasNotificationSettings && (
          <aside className="flex flex-col items-start gap-mds-12 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24">
            <h2 className="flex items-center gap-mds-8 text-base font-bold text-mds-text">
              <Settings2 className="size-mds-icon-md text-mds-text-muted" aria-hidden />
              {t("notifications.settingsCard.title")}
            </h2>
            <p className="body-sm text-mds-text-muted">
              {t("notifications.settingsCard.description")}
            </p>
            <Button asChild variant="outline" size="sm">
              <Link
                to={`/settings?${SETTINGS_TAB_QUERY_PARAM}=${SETTINGS_TABS.NOTIFICATIONS}`}
                data-testid={NOTIFICATIONS_HANDLES.SETTINGS_LINK}
              >
                {t("notifications.settingsCard.action")}
              </Link>
            </Button>
          </aside>
        )}
      </div>
    </PageWrapper>
  );
}
