import { useTranslation } from "react-i18next";

import { tabNavListClassName, tabNavTriggerClassName } from "~/components/ui/tab-nav";
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs";

import { REPORTS_HANDLES } from "../../../../e2e/data/reports/handles";
import { REPORT_VIEW_TABS } from "../constants/reports.constants";

import type { ReportView } from "../types/reports.types";

type ReportViewTabsProps = {
  view: ReportView;
  onViewChange: (view: ReportView) => void;
};

export function ReportViewTabs({ view, onViewChange }: ReportViewTabsProps) {
  const { t } = useTranslation();

  return (
    <Tabs value={view} onValueChange={(nextView) => onViewChange(nextView as ReportView)}>
      <TabsList aria-label={t("reports.views.title")} className={tabNavListClassName}>
        {REPORT_VIEW_TABS.map(({ view: tabView, icon: ViewIcon }) => (
          <TabsTrigger
            key={tabView}
            value={tabView}
            data-testid={REPORTS_HANDLES.viewTab(tabView)}
            className={tabNavTriggerClassName}
          >
            <ViewIcon className="size-4" aria-hidden="true" />
            {t(`reports.views.${tabView}`)}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
