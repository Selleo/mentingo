import { useSearchParams } from "@remix-run/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useCompetenciesSummary } from "~/api/queries/useCompetenciesSummary";
import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { useCreatorView } from "~/modules/LiveCreators/creatorViewContext";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";
import { useWantedCreatorItem } from "~/modules/LiveCreators/useRevealCreatorItem";

import { COMPETENCIES_SETUP_STEPS } from "../utils/competenciesReadiness.utils";
import { projectDraftSummary } from "../utils/competenciesSetup.utils";
import {
  WORKSPACE_SEARCH_PARAMS,
  WORKSPACE_TABS,
  getDraftItemTab,
  parseWorkspaceTab,
} from "../utils/competenciesWorkspace.utils";

import type { CompetenciesWorkspaceOptions } from "./competencies-hooks.types";
import type { CompetencyCatalogItem, CompetencyTrackItem } from "../competencies.types";
import type { CompetenciesSetupStep } from "../utils/competenciesReadiness.utils";
import type { WorkspaceSearchParam, WorkspaceTab } from "../utils/competenciesWorkspace.utils";

export function useCompetenciesWorkspace({ capabilities }: CompetenciesWorkspaceOptions) {
  const { t } = useTranslation();
  const { data: user } = useCurrentUser();
  const [searchParams, setSearchParams] = useSearchParams();
  const session = useLiveCreator();
  const { changes } = useCreatorView();
  // A reopened draft starts where its first change is.
  const [landingTab] = useState(() =>
    changes.length ? getDraftItemTab(changes[0], changes) : undefined,
  );
  const parsedTab = parseWorkspaceTab(
    searchParams.get(WORKSPACE_SEARCH_PARAMS.TAB),
    capabilities,
    searchParams.get(WORKSPACE_SEARCH_PARAMS.SECTION),
  );
  const isDrafting = Boolean(session && capabilities.canManage);
  const opensAtDraft = isDrafting && !searchParams.get(WORKSPACE_SEARCH_PARAMS.TAB);
  const tab = (opensAtDraft && landingTab) || parsedTab;
  const personId = searchParams.get(WORKSPACE_SEARCH_PARAMS.PERSON);
  const [categoryEditorOpen, setCategoryEditorOpen] = useState(false);
  const [catalogEditor, setCatalogEditor] = useState<{ value?: CompetencyCatalogItem } | null>(
    null,
  );
  const [trackEditor, setTrackEditor] = useState<{ track?: CompetencyTrackItem } | null>(null);
  const { data: savedSummary, isPending, isError, refetch } = useCompetenciesSummary();
  const summary = savedSummary && projectDraftSummary(savedSummary, session?.snapshot.items ?? []);
  const userId = user?.id ?? "";
  const canSeeTeam = capabilities.canManage || capabilities.canPlan;

  const updateSearchParams = (
    changes: Partial<Record<WorkspaceSearchParam, string | null>> & { creatorSessionId?: null },
    replace = false,
  ) =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { preventScrollReset: true, replace },
    );
  const openTab = (value: WorkspaceTab, replace = false) =>
    updateSearchParams(
      {
        [WORKSPACE_SEARCH_PARAMS.TAB]: value,
        [WORKSPACE_SEARCH_PARAMS.PERSON]: null,
        [WORKSPACE_SEARCH_PARAMS.SECTION]: null,
      },
      replace,
    );
  /** The page stays as it is, and the draft stays among the earlier AI conversations. */
  const closeDraft = () =>
    updateSearchParams({
      [WORKSPACE_SEARCH_PARAMS.TAB]: tab,
      creatorSessionId: null,
    });

  // The element to look at may be on another tab.
  const wanted = useWantedCreatorItem();
  const showWanted = useRef<() => void>();
  showWanted.current = () => {
    if (!isDrafting || !wanted) return;
    // AI writes a category before the competencies that decide where it shows.
    if (!wanted.isRequested && wanted.item.kind === "category") return;
    const wantedTab = getDraftItemTab(wanted.item, changes);
    if (wantedTab !== tab || personId) openTab(wantedTab, true);
  };
  useEffect(() => showWanted.current?.(), [wanted?.key]);

  const openPerson = (id: string) => {
    if (id === userId && !canSeeTeam) return openTab(WORKSPACE_TABS.OWN);
    updateSearchParams({ [WORKSPACE_SEARCH_PARAMS.PERSON]: id });
  };
  const closePerson = () => updateSearchParams({ [WORKSPACE_SEARCH_PARAMS.PERSON]: null });
  const startSetupStep = (step: CompetenciesSetupStep) =>
    match(step)
      .with(COMPETENCIES_SETUP_STEPS.CATEGORIES, () => {
        openTab(WORKSPACE_TABS.SETUP);
        setCategoryEditorOpen(true);
      })
      .with(COMPETENCIES_SETUP_STEPS.COMPETENCIES, () => {
        openTab(WORKSPACE_TABS.CATALOG);
        setCatalogEditor({});
      })
      .with(COMPETENCIES_SETUP_STEPS.TRACKS, () => {
        openTab(WORKSPACE_TABS.TRACKS);
        setTrackEditor({});
      })
      .with(COMPETENCIES_SETUP_STEPS.ASSIGNMENTS, () => openTab(WORKSPACE_TABS.OVERVIEW))
      .exhaustive();

  return {
    t,
    user,
    tab,
    personId,
    categoryEditorOpen,
    setCategoryEditorOpen,
    catalogEditor,
    setCatalogEditor,
    trackEditor,
    setTrackEditor,
    summary,
    savedSummary,
    isPending,
    isError,
    refetch,
    userId,
    canSeeTeam,
    session,
    draftChanges: changes,
    openTab,
    closeDraft,
    openPerson,
    closePerson,
    startSetupStep,
    capabilities,
  };
}
