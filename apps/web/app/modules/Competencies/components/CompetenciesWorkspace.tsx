import { PageHeader } from "~/components/PageHeader/PageHeader";
import { PageWrapper } from "~/components/PageWrapper";
import { Tabs, TabsContent } from "~/components/ui/tabs";
import {
  projectCompetencyDraft,
  projectProfileDraft,
} from "~/modules/LiveCreators/competencyDraft";
import { CreatorControls } from "~/modules/LiveCreators/CreatorControls";
import { LiveCreatorContext } from "~/modules/LiveCreators/liveCreatorContext";
import { LiveCreatorEntry } from "~/modules/LiveCreators/LiveCreatorEntry";
import { useAiCreatorAvailable } from "~/modules/LiveCreators/useAiCreatorAvailable";

import { COMPETENCIES_HANDLES } from "../../../../e2e/data/competencies/handles";
import { CompetenciesError, CompetenciesLoading } from "../CompetenciesStates";
import { useCompetenciesWorkspace } from "../hooks/useCompetenciesWorkspace";
import {
  COMPETENCIES_PATH,
  WORKSPACE_TABS,
  getWorkspacePresentation,
} from "../utils/competenciesWorkspace.utils";

import { CompetenciesCatalog, CompetenciesCatalogEditor } from "./CompetenciesCatalog";
import { CompetenciesOverview } from "./CompetenciesOverview";
import { CompetenciesPerson } from "./CompetenciesPerson";
import { CompetenciesReview } from "./CompetenciesReview";
import { CompetenciesSetup } from "./CompetenciesSetup";
import { CompetenciesTrackEditor, CompetenciesTracks } from "./CompetenciesTracks";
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
    canSeeTeam,
    session,
    draftChanges,
    openTab,
    closeDraft,
    openPerson,
    closePerson,
    startSetupStep,
  } = useCompetenciesWorkspace({ capabilities });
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
  const stateBreadcrumbs = [{ title: t("competencies.title"), href: COMPETENCIES_PATH }];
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
    draftChanges,
  );
  const hasSingleTab = tabs.length === 1;

  return (
    <PageWrapper
      breadcrumbs={[
        ...(hasSingleTab ? [] : stateBreadcrumbs),
        { title: activeTabLabel, href: `${COMPETENCIES_PATH}?tab=${tab}` },
      ]}
    >
      <div className="flex min-w-0 flex-col gap-6" data-testid={COMPETENCIES_HANDLES.PAGE}>
        <PageHeader
          title={hasSingleTab ? activeTabLabel : t("competencies.title")}
          description={pageDescription}
          actions={
            capabilities.canManage &&
            aiAvailable &&
            !session && <LiveCreatorEntry domain="competencies" />
          }
        />
        {capabilities.canManage && <CreatorControls onClose={closeDraft} />}
        <Tabs value={tab} onValueChange={(value) => openTab(value as WorkspaceTab)}>
          <CompetenciesWorkspaceTabs tabs={tabs} activeTab={tab} />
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
              {/* People work with saved profiles only, so these tabs leave the AI draft out. */}
              <LiveCreatorContext.Provider value={null}>
                <TabsContent value={WORKSPACE_TABS.OVERVIEW}>
                  <CompetenciesOverview
                    summary={savedSummary ?? summary}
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
              </LiveCreatorContext.Provider>
              {capabilities.canManage && (
                <>
                  <TabsContent value={WORKSPACE_TABS.CATALOG}>
                    <CompetenciesCatalog
                      onEdit={(value) => setCatalogEditor({ value })}
                      onCreate={() => setCatalogEditor({})}
                    />
                  </TabsContent>
                  <TabsContent value={WORKSPACE_TABS.TRACKS}>
                    <CompetenciesTracks
                      onEdit={(track) => setTrackEditor({ track })}
                      onCreate={
                        summary.setup.competencies > 0 ? () => setTrackEditor({}) : undefined
                      }
                    />
                  </TabsContent>
                  <TabsContent value={WORKSPACE_TABS.SETUP}>
                    <CompetenciesSetup warningDays={summary.warningDays} />
                  </TabsContent>
                </>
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
