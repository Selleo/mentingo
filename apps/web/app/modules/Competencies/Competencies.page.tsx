import { useTranslation } from "react-i18next";

import { useCompetenciesConfiguration } from "~/api/queries/useCompetenciesConfiguration";
import { PageHeader } from "~/components/PageHeader/PageHeader";
import { PageWrapper } from "~/components/PageWrapper";
import { LiveCreatorBoundary } from "~/modules/LiveCreators/LiveCreatorBoundary";

import { CompetenciesEmpty, CompetenciesError, CompetenciesLoading } from "./CompetenciesStates";
import { CompetenciesWorkspace } from "./components/CompetenciesWorkspace";
import { COMPETENCIES_PATH } from "./utils/competenciesWorkspace.utils";

export default function CompetenciesPage() {
  const { t } = useTranslation();
  const configuration = useCompetenciesConfiguration();
  const breadcrumbs = [{ title: t("competencies.title"), href: COMPETENCIES_PATH }];
  if (configuration.isPending)
    return (
      <PageWrapper breadcrumbs={breadcrumbs}>
        <CompetenciesLoading label={t("competencies.loading")} />
      </PageWrapper>
    );
  if (configuration.isError)
    return (
      <PageWrapper breadcrumbs={breadcrumbs}>
        <CompetenciesError
          title={t("competencies.serviceError")}
          actionLabel={t("competencies.retry")}
          onRetry={() => void configuration.refetch()}
        />
      </PageWrapper>
    );
  if (!configuration.data?.enabled)
    return (
      <PageWrapper breadcrumbs={breadcrumbs}>
        <div className="flex flex-col gap-4">
          <PageHeader title={t("competencies.title")} />
          <CompetenciesEmpty message={t("competencies.unavailable")} />
        </div>
      </PageWrapper>
    );
  return (
    <LiveCreatorBoundary domain="competencies">
      <CompetenciesWorkspace capabilities={configuration.data} />
    </LiveCreatorBoundary>
  );
}

export { CompetenciesPerson } from "./components/CompetenciesPerson";

export { CompetenciesWorkspace } from "./components/CompetenciesWorkspace";

export {
  WORKSPACE_SEARCH_PARAMS,
  WORKSPACE_TABS,
  getDefaultWorkspaceTab,
  parseWorkspaceTab,
  type Capabilities,
  type WorkspaceSearchParam,
  type WorkspaceTab,
} from "./utils/competenciesWorkspace.utils";
