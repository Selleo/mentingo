import { useNavigate, useParams, useSearchParams } from "@remix-run/react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { PageHeader } from "~/components/PageHeader/PageHeader";
import { PageWrapper } from "~/components/PageWrapper";
import { cn } from "~/lib/utils";
import { AiViewSwitch } from "~/modules/Assistant/components/AiViewSwitch";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { AI_CONVERSATIONS_HANDLES } from "../../../../e2e/data/ai-conversations/handles";

import { AI_CONVERSATIONS_PATH, removeLegacyConversationFilters } from "./aiConversations.utils";
import { AiConversationsTable } from "./AiConversationsTable";
import { ConversationReader } from "./ConversationReader";

export default function AiConversationsPage() {
  const { t } = useTranslation();
  const { threadId } = useParams();
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const [rawSearchParams] = useSearchParams();
  const rawSearch = rawSearchParams.toString();
  const search = removeLegacyConversationFilters(rawSearchParams).toString();

  useEffect(() => {
    const params = new URLSearchParams(rawSearch);
    if (!params.has("userId") && !params.has("ownerName")) return;

    const path = threadId ? `${AI_CONVERSATIONS_PATH}/${threadId}` : AI_CONVERSATIONS_PATH;
    navigate(`${path}?${search}`, { replace: true });
  }, [rawSearch, search, threadId, navigate]);

  return (
    <PageWrapper
      breadcrumbs={[
        { title: t("navigationSideBar.aiAssistant"), href: "/assistant" },
        { title: t("assistant.views.conversations"), href: AI_CONVERSATIONS_PATH },
      ]}
      // The open conversation fills the page and scrolls inside its own card.
      className={cn({ "flex min-h-0 flex-1 flex-col": threadId })}
      wrapperClassName={cn({ "h-[calc(100%-var(--top-bar-height))] min-h-0": threadId })}
    >
      <div
        data-testid={AI_CONVERSATIONS_HANDLES.PAGE}
        className={cn({ "flex min-h-0 flex-1": threadId })}
      >
        {threadId ? (
          <div className="flex min-w-0 flex-1 overflow-hidden rounded-mds-card border border-mds-border bg-mds-bg-surface">
            <ConversationReader
              key={threadId}
              threadId={threadId}
              language={language}
              search={search ? `?${search}` : ""}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-mds-16">
            <PageHeader
              title={t("navigationSideBar.aiAssistant")}
              description={t("aiConversations.description")}
            />
            <AiViewSwitch active="conversations" />
            <AiConversationsTable />
          </div>
        )}
      </div>
    </PageWrapper>
  );
}
