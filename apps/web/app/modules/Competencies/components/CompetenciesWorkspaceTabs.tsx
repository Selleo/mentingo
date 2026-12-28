import { useTranslation } from "react-i18next";

import { tabNavListClassName, tabNavTriggerClassName } from "~/components/ui/tab-nav";
import { TabsList, TabsTrigger } from "~/components/ui/tabs";
import { cn } from "~/lib/utils";

import type { WorkspaceTab } from "../utils/competenciesWorkspace.utils";
import type { LucideIcon } from "lucide-react";

type CompetenciesWorkspaceTabsProps = {
  tabs: { value: WorkspaceTab; label: string; icon: LucideIcon; testId: string; count?: number }[];
};

export function CompetenciesWorkspaceTabs({ tabs }: CompetenciesWorkspaceTabsProps) {
  const { t } = useTranslation();
  return (
    <TabsList aria-label={t("competencies.title")} className={cn(tabNavListClassName, "mb-mds-24")}>
      {tabs.map((item) => (
        <TabsTrigger
          key={item.value}
          className={tabNavTriggerClassName}
          value={item.value}
          data-testid={item.testId}
        >
          <item.icon className="size-4 shrink-0" aria-hidden="true" />
          {item.label}
          {Boolean(item.count) && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-warning-400 px-1.5 text-xs font-semibold text-neutral-950">
              {item.count}
            </span>
          )}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}
