import {
  BriefcaseBusiness,
  ClipboardCheck,
  LayoutDashboard,
  Milestone,
  Settings2,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { match } from "ts-pattern";

import { COMPETENCIES_HANDLES } from "../../../../e2e/data/competencies/handles";

import type { CompetenciesSummary } from "../competencies.types";
import type { TFunction } from "i18next";
import type { LiveCreatorItem } from "~/modules/LiveCreators/liveCreator.types";

export type Capabilities = { canManage: boolean; canPlan: boolean };

export const COMPETENCIES_PATH = "/competencies";

export const WORKSPACE_TABS = {
  OVERVIEW: "overview",
  OWN: "own",
  CATALOG: "catalog",
  TRACKS: "tracks",
  REVIEW: "review",
  SETUP: "setup",
} as const;

export type WorkspaceTab = (typeof WORKSPACE_TABS)[keyof typeof WORKSPACE_TABS];

export type WorkspaceTabItem = {
  value: WorkspaceTab;
  label: string;
  icon: LucideIcon;
  testId: string;
  count?: number;
  changeCount?: number;
};

export const WORKSPACE_SEARCH_PARAMS = {
  TAB: "tab",
  PERSON: "person",
  SECTION: "section",
} as const;

export type WorkspaceSearchParam =
  (typeof WORKSPACE_SEARCH_PARAMS)[keyof typeof WORKSPACE_SEARCH_PARAMS];

/** `?tab=setup&section=…` links from when the catalogue and profiles were sections of Setup. */
const LEGACY_SETUP_SECTION_TABS: Record<string, WorkspaceTab> = {
  competencies: WORKSPACE_TABS.CATALOG,
  tracks: WORKSPACE_TABS.TRACKS,
};

export function getDefaultWorkspaceTab(capabilities: Capabilities): WorkspaceTab {
  if (capabilities.canManage || capabilities.canPlan) return WORKSPACE_TABS.OVERVIEW;
  return WORKSPACE_TABS.OWN;
}

export function parseWorkspaceTab(
  value: string | null,
  capabilities: Capabilities,
  section: string | null = null,
): WorkspaceTab {
  const defaultTab = getDefaultWorkspaceTab(capabilities);
  return match(value)
    .with(WORKSPACE_TABS.SETUP, (tab) =>
      capabilities.canManage ? (LEGACY_SETUP_SECTION_TABS[section ?? ""] ?? tab) : defaultTab,
    )
    .with(WORKSPACE_TABS.CATALOG, WORKSPACE_TABS.TRACKS, (tab) =>
      capabilities.canManage ? tab : defaultTab,
    )
    .with(WORKSPACE_TABS.REVIEW, (tab) => tab)
    .otherwise(() => defaultTab);
}

/** The tab where a draft element shows. A category heads its competencies when AI drafts any. */
export function getDraftItemTab(item: LiveCreatorItem, items: LiveCreatorItem[]): WorkspaceTab {
  return match(item.kind)
    .with("profile", () => WORKSPACE_TABS.TRACKS)
    .with("settings", () => WORKSPACE_TABS.SETUP)
    .with("category", () =>
      items.some(({ kind, value }) => kind === "competency" && value.categoryId === item.id)
        ? WORKSPACE_TABS.CATALOG
        : WORKSPACE_TABS.SETUP,
    )
    .otherwise(() => WORKSPACE_TABS.CATALOG);
}

export function getWorkspacePresentation(
  capabilities: Capabilities,
  summary: CompetenciesSummary,
  tab: WorkspaceTab,
  t: TFunction,
  /** Elements an open AI draft changes. */
  draftChanges: LiveCreatorItem[] = [],
) {
  const canSeeTeam = capabilities.canManage || capabilities.canPlan;
  const allTabs: WorkspaceTabItem[] = [
    ...(canSeeTeam
      ? [
          {
            value: WORKSPACE_TABS.OVERVIEW,
            label: t(
              capabilities.canManage ? "competencies.tabs.overview" : "competencies.tabs.team",
            ),
            icon: LayoutDashboard,
            testId: COMPETENCIES_HANDLES.OVERVIEW,
          },
        ]
      : [
          {
            value: WORKSPACE_TABS.OWN,
            label: t("competencies.own"),
            icon: UserRound,
            testId: COMPETENCIES_HANDLES.OWN,
          },
        ]),
    ...(capabilities.canManage
      ? [
          {
            value: WORKSPACE_TABS.CATALOG,
            label: t("competencies.tabs.catalog"),
            icon: Milestone,
            testId: COMPETENCIES_HANDLES.CATALOG,
            count: summary.setup.competencies,
          },
          {
            value: WORKSPACE_TABS.TRACKS,
            label: t("competencies.setupSection.tracksTitle"),
            icon: BriefcaseBusiness,
            testId: COMPETENCIES_HANDLES.TRACKS,
            count: summary.setup.tracks,
          },
        ]
      : []),
    ...(summary.isVerifier
      ? [
          {
            value: WORKSPACE_TABS.REVIEW,
            label: t("competencies.tabs.approvals"),
            icon: ClipboardCheck,
            testId: COMPETENCIES_HANDLES.REVIEW,
            count: summary.pendingReviewCount,
          },
        ]
      : []),
    ...(capabilities.canManage
      ? [
          {
            value: WORKSPACE_TABS.SETUP,
            label: t("competencies.tabs.setup"),
            icon: Settings2,
            testId: COMPETENCIES_HANDLES.SETUP,
          },
        ]
      : []),
  ];
  const tabs = allTabs.map((item) => ({
    ...item,
    changeCount: draftChanges.filter(
      (change) => getDraftItemTab(change, draftChanges) === item.value,
    ).length,
  }));
  const activeTabLabel = tabs.find((item) => item.value === tab)?.label ?? t("competencies.title");
  const pageDescription = match(tab)
    .with(WORKSPACE_TABS.OVERVIEW, () =>
      t(
        capabilities.canManage
          ? "competencies.descriptionByView.overview"
          : "competencies.descriptionByView.team",
      ),
    )
    .with(WORKSPACE_TABS.OWN, () => t("competencies.descriptionByView.ownWithoutTrack"))
    .with(WORKSPACE_TABS.CATALOG, () => t("competencies.setupSection.competenciesDescription"))
    .with(WORKSPACE_TABS.TRACKS, () => t("competencies.setupSection.tracksDescription"))
    .with(WORKSPACE_TABS.REVIEW, () => t("competencies.descriptionByView.review"))
    .with(WORKSPACE_TABS.SETUP, () => t("competencies.descriptionByView.setup"))
    .exhaustive();

  return { tabs, activeTabLabel, pageDescription };
}
