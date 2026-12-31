import { useTranslation } from "react-i18next";

import {
  getSegmentedControlItemClassName,
  SegmentedControlCount,
  segmentedControlClassName,
} from "~/components/ui/segmented-control";
import { TabsList, TabsTrigger } from "~/components/ui/tabs";
import { cn } from "~/lib/utils";

import type { WorkspaceTab, WorkspaceTabItem } from "../utils/competenciesWorkspace.utils";

type CompetenciesWorkspaceTabsProps = {
  tabs: WorkspaceTabItem[];
  activeTab: WorkspaceTab;
};

/** Sections of the workspace. Renders nothing when the person has only one. */
export function CompetenciesWorkspaceTabs({ tabs, activeTab }: CompetenciesWorkspaceTabsProps) {
  const { t } = useTranslation();
  if (tabs.length < 2) return null;

  return (
    <TabsList
      aria-label={t("competencies.title")}
      className={cn(segmentedControlClassName, "mb-mds-24 justify-start")}
    >
      {tabs.map(({ value, label, icon: Icon, testId, count, changeCount = 0 }) => {
        const isActive = value === activeTab;
        return (
          <TabsTrigger
            key={value}
            value={value}
            data-testid={testId}
            className={cn(
              getSegmentedControlItemClassName(isActive),
              "py-0 data-[state=active]:bg-primary-100 data-[state=active]:text-primary-700 data-[state=active]:shadow-none",
            )}
          >
            <Icon aria-hidden />
            <span className="sr-only md:not-sr-only">{label}</span>
            {count !== undefined && <SegmentedControlCount>{count}</SegmentedControlCount>}
            {changeCount > 0 && (
              <span className="size-2 shrink-0 rounded-full bg-primary-600">
                <span className="sr-only">
                  {t("liveCreator.bar.count", { count: changeCount })}
                </span>
              </span>
            )}
          </TabsTrigger>
        );
      })}
    </TabsList>
  );
}
