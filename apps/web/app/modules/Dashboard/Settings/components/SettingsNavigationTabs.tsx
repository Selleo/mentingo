import { useSearchParams } from "@remix-run/react";
import { Suspense } from "react";
import { useTranslation } from "react-i18next";

import { PageHeader } from "~/components/PageHeader/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import Loader from "~/modules/common/Loader/Loader";

import { SETTINGS_PAGE_HANDLES } from "../../../../../e2e/data/settings/handles";
import { SETTINGS_TAB_QUERY_PARAM } from "../constants";

import type { SettingsTabValue } from "../constants";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type SettingsTab = {
  value: SettingsTabValue;
  label: string;
  icon: LucideIcon;
  content: ReactNode;
  tabTestId: string;
  contentTestId: string;
  warningTestId?: string;
};

interface SettingsNavigationTabsProps {
  tabs: SettingsTab[];
}

export function SettingsNavigationTabs({ tabs }: SettingsNavigationTabsProps) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const header = (
    <PageHeader title={t("settings.title")} description={t("pageDescriptions.settings")} />
  );

  if (tabs.length === 0) {
    return (
      <div className="flex w-full flex-col gap-mds-24">
        {header}
        <section
          id="settings-tabs"
          className="rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24"
        >
          <p
            className="text-sm text-mds-text-muted"
            data-testid={SETTINGS_PAGE_HANDLES.NO_AVAILABLE_SETTINGS}
          >
            {t("settings.supportModeNoAvailable")}
          </p>
        </section>
      </div>
    );
  }

  const requestedTab = searchParams.get(SETTINGS_TAB_QUERY_PARAM);
  const activeTab = tabs.find((tab) => tab.value === requestedTab)?.value ?? tabs[0].value;

  const changeActiveTab = (value: string) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set(SETTINGS_TAB_QUERY_PARAM, value);
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <Tabs
      value={activeTab}
      onValueChange={changeActiveTab}
      orientation="vertical"
      className="flex w-full flex-col gap-mds-24 bg-transparent"
    >
      {header}

      <div className="grid grid-cols-1 items-start gap-mds-24 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-mds-32">
        <nav
          id="settings-tabs"
          data-testid={SETTINGS_PAGE_HANDLES.TABS}
          aria-label={t("settings.title")}
          className="overflow-x-auto lg:sticky lg:top-mds-16 lg:overflow-visible"
        >
          <TabsList className="flex h-auto w-max min-w-full items-stretch justify-start gap-mds-4 rounded-none bg-transparent p-0 lg:w-full lg:flex-col">
            {tabs.map(({ value, label, icon: Icon, tabTestId, warningTestId }) => (
              <TabsTrigger
                key={value}
                value={value}
                data-testid={tabTestId}
                className="relative h-mds-40 shrink-0 justify-start gap-mds-12 rounded-mds-highlight px-mds-12 py-0 text-sm font-medium text-mds-text-secondary transition-colors duration-mds-control ease-mds-out hover:bg-primary-50 hover:text-mds-text data-[state=active]:bg-primary-100 data-[state=active]:text-primary-800 data-[state=active]:shadow-none lg:w-full"
              >
                <Icon className="size-mds-icon-md shrink-0" aria-hidden="true" />
                {label}
                {warningTestId && (
                  <span
                    className="ml-auto size-2 shrink-0 rounded-full bg-error-500"
                    data-testid={warningTestId}
                  />
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </nav>

        <div className="min-w-0">
          {tabs.map(({ value, content, contentTestId }) => (
            <TabsContent
              key={value}
              value={value}
              className="m-0 flex flex-col gap-mds-24"
              data-testid={contentTestId}
            >
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center">
                    <Loader />
                  </div>
                }
              >
                {content}
              </Suspense>
            </TabsContent>
          ))}
        </div>
      </div>
    </Tabs>
  );
}
