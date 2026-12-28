import { Link } from "@remix-run/react";
import { useTranslation } from "react-i18next";

import { PageWrapper } from "~/components/PageWrapper";
import { Button } from "~/components/ui/button";
import { NotificationsTabContent } from "~/modules/Dashboard/Settings/components/NotificationsTabContent";
import { SETTINGS_TAB_QUERY_PARAM, SETTINGS_TABS } from "~/modules/Dashboard/Settings/constants";
import { useNotificationSettingsAvailability } from "~/modules/Dashboard/Settings/hooks/useNotificationSettingsAvailability";
import { setPageTitle } from "~/utils/setPageTitle";

import { NOTIFICATIONS_POPOVER_VARIANT, NotificationsPopover } from "./components";
import { NOTIFICATIONS_HANDLES } from "./handles";

import type { MetaFunction } from "@remix-run/react";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.notifications");

export default function NotificationsPage() {
  const { t } = useTranslation();
  const { hasNotificationSettings, hasDiscussions, settings } =
    useNotificationSettingsAvailability();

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
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-mds-24 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <NotificationsPopover variant={NOTIFICATIONS_POPOVER_VARIANT.PAGE} />
        {hasNotificationSettings && settings && (
          <aside
            aria-label={t("notifications.settingsCard.title")}
            className="flex flex-col items-stretch gap-mds-16"
          >
            <NotificationsTabContent
              hasDiscussions={hasDiscussions}
              settings={settings}
              isStacked
            />
            <Button asChild variant="outline" size="sm" className="self-start">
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
