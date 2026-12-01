import { PageWrapper } from "~/components/PageWrapper";
import { Tabs, TabsContent } from "~/components/ui/tabs";
import {
  projectCompetencyDraft,
  projectProfileDraft,
} from "~/modules/LiveCreators/competencyDraft";
import { CreatorControls } from "~/modules/LiveCreators/CreatorControls";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";
import { LiveCreatorEntry } from "~/modules/LiveCreators/LiveCreatorEntry";
import { useAiCreatorAvailable } from "~/modules/LiveCreators/useAiCreatorAvailable";

import { COMPETENCIES_HANDLES } from "../../../../e2e/data/competencies/handles";
import { CompetenciesError, CompetenciesLoading } from "../CompetenciesStates";
import { useCompetenciesWorkspace } from "../hooks/useCompetenciesWorkspace";
import {
  WORKSPACE_SEARCH_PARAMS,
  WORKSPACE_TABS,
  getWorkspacePresentation,
} from "../utils/competenciesWorkspace.utils";

import { CompetenciesCatalogEditor } from "./CompetenciesCatalog";
import { CompetenciesOverview } from "./CompetenciesOverview";
import { CompetenciesPerson } from "./CompetenciesPerson";
import { CompetenciesReview } from "./CompetenciesReview";
import { CompetenciesSetup } from "./CompetenciesSetup";
import { CompetenciesTrackEditor } from "./CompetenciesTracks";
import { CompetenciesWorkspaceTabs } from "./CompetenciesWorkspaceTabs";
import { CompetencyCategoryEditor } from "./CompetencyCategoryEditor";

import type { CompetenciesWorkspaceOptions } from "../hooks/competencies-hooks.types";
import type { WorkspaceTab } from "../utils/competenciesWorkspace.utils";

export type CompetenciesWorkspaceProps = CompetenciesWorkspaceOptions;

export function CompetenciesWorkspace({ capabilities }: CompetenciesWorkspaceProps) {
  const aiAvailable = useAiCreatorAvailable("competencies");
  const {
    t,
    user,
    tab,
    personId,
    setupSection,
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
    canSeeTeam,
    updateSearchParams,
    openTab,
    openPerson,
    closePerson,
    startSetupStep,
  } = useCompetenciesWorkspace({ capabilities });
  const session = useLiveCreator();
  const catalogDraft = session?.snapshot.items.find(
    (item) => item.kind === "competency" && item.id === catalogEditor?.value?.id,
  );
  const profileDraft = session?.snapshot.items.find(
    (item) => item.kind === "profile" && item.id === trackEditor?.track?.id,
  );
  const currentCompetency =
    catalogDraft && session
      ? projectCompetencyDraft(catalogDraft, session.snapshot.items, catalogEditor?.value)
      : catalogEditor?.value;
  const currentTrack = profileDraft
    ? projectProfileDraft(profileDraft, trackEditor?.track)
    : trackEditor?.track;
  const stateBreadcrumbs = [
    { title: "Mentingo", href: "/dashboard" },
    { title: t("competencies.title"), href: "/competencies" },
  ];
  if (isPending)
    return (
      <PageWrapper breadcrumbs={stateBreadcrumbs}>
        <CompetenciesLoading label={t("competencies.loading")} />
      </PageWrapper>
    );
  if (isError || !summary || !user)
    return (
      <PageWrapper breadcrumbs={stateBreadcrumbs}>
        <CompetenciesError
          title={t("competencies.serviceError")}
          actionLabel={t("competencies.retry")}
          onRetry={() => void refetch()}
        />
      </PageWrapper>
    );

  const { tabs, activeTabLabel, pageDescription } = getWorkspacePresentation(
    capabilities,
    summary,
    tab,
    t,
  );

  return (
    <PageWrapper
      breadcrumbs={[...stateBreadcrumbs, { title: activeTabLabel, href: "/competencies" }]}
    >
      <div className="flex min-w-0 flex-col gap-6" data-testid={COMPETENCIES_HANDLES.PAGE}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h1 className="h4 leading-tight text-neutral-950">{t("competencies.title")}</h1>
            <p className="body-sm max-w-3xl text-neutral-800">{pageDescription}</p>
          </div>
          {capabilities.canManage && aiAvailable && !session && (
            <LiveCreatorEntry domain="competencies" />
          )}
        </div>
        {capabilities.canManage && <CreatorControls />}
        <Tabs value={tab} onValueChange={(value) => openTab(value as WorkspaceTab)}>
          <CompetenciesWorkspaceTabs tabs={tabs} />
          {personId && (
            <CompetenciesPerson
              key={personId}
              subjectId={personId}
              userId={user.id}
              canManage={capabilities.canManage}
              canCompare={canSeeTeam}
              backLabel={t("competencies.backTo", { tab: activeTabLabel })}
              onBack={closePerson}
            />
          )}
          {!personId && (
            <>
              <TabsContent value={WORKSPACE_TABS.OVERVIEW}>
                <CompetenciesOverview
                  summary={summary}
                  canManage={capabilities.canManage}
                  onPersonOpen={openPerson}
                  onSetupStepStart={startSetupStep}
                />
              </TabsContent>
              <TabsContent value={WORKSPACE_TABS.OWN}>
                <CompetenciesPerson
                  subjectId={user.id}
                  userId={user.id}
                  canManage={capabilities.canManage}
                  canCompare={false}
                />
              </TabsContent>
              {summary.isVerifier && (
                <TabsContent value={WORKSPACE_TABS.REVIEW}>
                  <CompetenciesReview onSubject={openPerson} />
                </TabsContent>
              )}
              {capabilities.canManage && (
                <TabsContent value={WORKSPACE_TABS.SETUP}>
                  <CompetenciesSetup
                    summary={summary}
                    section={setupSection}
                    onSectionChange={(section) =>
                      updateSearchParams({ [WORKSPACE_SEARCH_PARAMS.SECTION]: section })
                    }
                    onCompetencyEdit={(value) => setCatalogEditor({ value })}
                    onTrackEdit={(track) => setTrackEditor({ track })}
                  />
                </TabsContent>
              )}
            </>
          )}
        </Tabs>
        {capabilities.canManage && categoryEditorOpen && (
          <CompetencyCategoryEditor onClose={() => setCategoryEditorOpen(false)} />
        )}
        {capabilities.canManage && trackEditor && (
          <CompetenciesTrackEditor track={currentTrack} close={() => setTrackEditor(null)} />
        )}
        {capabilities.canManage && catalogEditor && (
          <CompetenciesCatalogEditor
            value={currentCompetency}
            onClose={() => setCatalogEditor(null)}
          />
        )}
      </div>
    </PageWrapper>
  );
}
