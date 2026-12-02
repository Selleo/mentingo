import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { useTenantAccessEndedPage } from "~/api/queries/useTenantAccessEndedPage";
import ErrorPage from "~/components/ErrorPage/ErrorPage";

export default function TenantInactivePage() {
  const { t } = useTranslation();
  const { data: accessEndedPage, isPending } = useTenantAccessEndedPage();

  const accessEndedPageUrl = accessEndedPage?.url;

  useEffect(() => {
    if (accessEndedPageUrl) window.location.replace(accessEndedPageUrl);
  }, [accessEndedPageUrl]);

  if (isPending || accessEndedPageUrl) return null;

  return (
    <ErrorPage
      title={t("tenantInactive.title")}
      description={t("tenantInactive.description")}
      showAction={false}
    />
  );
}
