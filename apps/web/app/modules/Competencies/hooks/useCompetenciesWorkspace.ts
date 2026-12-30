import { useSearchParams } from "@remix-run/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useCompetenciesSummary } from "~/api/queries/useCompetenciesSummary";
import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";

import { COMPETENCIES_SETUP_STEPS } from "../utils/competenciesReadiness.utils";
import { projectDraftSummary } from "../utils/competenciesSetup.utils";
import {
  WORKSPACE_SEARCH_PARAMS,
  WORKSPACE_TABS,
  isConfigurationTab,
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
  const tab = parseWorkspaceTab(
    searchParams.get(WORKSPACE_SEARCH_PARAMS.TAB),
    capabilities,
    searchParams.get(WORKSPACE_SEARCH_PARAMS.SECTION),
  );
  const personId = searchParams.get(WORKSPACE_SEARCH_PARAMS.PERSON);
  const [categoryEditorOpen, setCategoryEditorOpen] = useState(false);
  const [catalogEditor, setCatalogEditor] = useState<{ value?: CompetencyCatalogItem } | null>(
    null,
  );
  const [trackEditor, setTrackEditor] = useState<{ track?: CompetencyTrackItem } | null>(null);
  const session = useLiveCreator();
  const { data: savedSummary, isPending, isError, refetch } = useCompetenciesSummary();
  const summary = savedSummary && projectDraftSummary(savedSummary, session?.snapshot.items ?? []);
  const userId = user?.id ?? "";
  const canSeeTeam = capabilities.canManage || capabilities.canPlan;

  const updateSearchParams = (changes: Partial<Record<WorkspaceSearchParam, string | null>>) =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (changes.tab && !isConfigurationTab(changes.tab)) next.delete("creatorSessionId");
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { preventScrollReset: true },
    );
  const openTab = (value: WorkspaceTab) =>
    updateSearchParams({
      [WORKSPACE_SEARCH_PARAMS.TAB]: value,
      [WORKSPACE_SEARCH_PARAMS.PERSON]: null,
      [WORKSPACE_SEARCH_PARAMS.SECTION]: null,
    });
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
    isPending,
    isError,
    refetch,
    userId,
    canSeeTeam,
    session,
    openTab,
    openPerson,
    closePerson,
    startSetupStep,
    capabilities,
  };
}
