import { Link, useSearchParams } from "@remix-run/react";
import { ACCESS_GUARD, PERMISSIONS } from "@repo/shared";
import { useEffect, useState, useMemo } from "react";
import { useTranslation } from "react-i18next";

import useAllQA from "~/api/queries/useAllQA";
import { PageHeader } from "~/components/PageHeader/PageHeader";
import { PageWrapper } from "~/components/PageWrapper";
import { Accordion } from "~/components/ui/accordion";
import { Button } from "~/components/ui/button";
import { ContentAccessGuard } from "~/Guards/AccessGuard";
import { usePermissions } from "~/hooks/usePermissions";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import QAItem from "~/modules/QA/components/QAItem";
import { setPageTitle } from "~/utils/setPageTitle";

import { QA_PAGE_HANDLES } from "../../../e2e/data/qa/handles";

import type { MetaFunction } from "@remix-run/react";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.qa");

export default function QAPage() {
  const { t } = useTranslation();

  const { hasAccess: canManageQA } = usePermissions({ required: PERMISSIONS.QA_MANAGE });
  const { language } = useLanguageStore();

  const { data: QA } = useAllQA(language);
  const [searchParams] = useSearchParams();
  const [openItem, setOpenItem] = useState<string | undefined>(undefined);
  const focusedQaId = searchParams.get("qaId") ?? undefined;

  useEffect(() => {
    if (!focusedQaId) return;
    if (!QA?.some((item) => item.id === focusedQaId)) return;

    setOpenItem(focusedQaId);
  }, [focusedQaId, QA]);

  useEffect(() => {
    if (!openItem) return;

    const target = document.getElementById(`qa-${openItem}`);
    if (!target) return;

    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [openItem]);

  const filteredQA = useMemo(() => {
    if (canManageQA) return QA;

    return QA?.filter((item) => {
      return item.availableLocales.includes(language);
    });
  }, [QA, canManageQA, language]);

  return (
    <ContentAccessGuard type={ACCESS_GUARD.UNREGISTERED_QA_ACCESS}>
      <PageWrapper
        role="main"
        data-testid={QA_PAGE_HANDLES.PAGE}
        className="!w-full !max-w-none"
        breadcrumbs={[{ title: t("navigationSideBar.qa"), href: "/qa" }]}
      >
        <div className="flex w-full flex-col gap-mds-24">
          <div className="flex h-auto w-full flex-col gap-6">
            <PageHeader
              title={t("QA.header")}
              description={t("QA.subHeader")}
              headingTestId={QA_PAGE_HANDLES.HEADING}
              actions={
                canManageQA && (
                  <Link to="/qa/new" className="ml-2">
                    <Button data-testid={QA_PAGE_HANDLES.CREATE_BUTTON}>
                      {t("qaView.button.createNew")}
                    </Button>
                  </Link>
                )
              }
            />
            {filteredQA && filteredQA.length > 0 && (
              <div
                className="rounded-2xl bg-white border-border border overflow-hidden"
                data-testid={QA_PAGE_HANDLES.ITEM_LIST}
              >
                <Accordion
                  type="single"
                  collapsible
                  className="w-full"
                  value={openItem}
                  onValueChange={(value) => setOpenItem(value || undefined)}
                >
                  {filteredQA?.map((item) => (
                    <QAItem
                      key={item.id}
                      id={item.id}
                      title={item.title}
                      description={item.description}
                      canManageQA={canManageQA}
                      availableLocales={item.availableLocales}
                    />
                  ))}
                </Accordion>
              </div>
            )}
          </div>
        </div>
      </PageWrapper>
    </ContentAccessGuard>
  );
}
