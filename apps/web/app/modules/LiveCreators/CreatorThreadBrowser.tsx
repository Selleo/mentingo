import { useNavigate } from "@remix-run/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useOpenLiveCreator } from "~/api/mutations/liveCreators/useOpenLiveCreator";
import { useCreatorHistory } from "~/api/queries/liveCreators/useCreatorHistory";
import { AuthoringSessionMenu } from "~/modules/CourseAuthoring/components/AuthoringSessionMenu";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { creatorSessionPath } from "./creatorSessionPath";

import type { LiveCreatorDomain } from "./liveCreator.types";

export function CreatorThreadBrowser({
  domain,
  targetId,
  sessionId,
  title,
}: {
  domain: LiveCreatorDomain;
  targetId?: string;
  sessionId?: string;
  title?: string;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const language = useLanguageStore((state) => state.language);
  const history = useCreatorHistory(domain, search, open);
  const { mutate: create, isPending: creating, error } = useOpenLiveCreator();
  function go(id: string, target?: string | null) {
    setOpen(false);
    setSearch("");
    navigate(creatorSessionPath(domain, id, target), { state: { resumeCreator: true } });
  }
  return (
    <div className="min-w-0">
      <AuthoringSessionMenu
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setSearch("");
        }}
        search={search}
        onSearchChange={(value) => setSearch(value.slice(0, 200))}
        sessions={
          history.data?.pages.flatMap((page) =>
            page.sessions.map((row) => ({
              ...row,
              title: row.title || new Date(row.createdAt).toLocaleString(language),
            })),
          ) ?? []
        }
        selectedSessionId={sessionId ?? null}
        selectedTitle={title ?? t("courseAuthoring.conversation.chats")}
        onSelect={(row) => go(row.sessionId, row.targetId)}
        onNewChat={() =>
          create(
            { domain, input: { brief: "", language, commandId: crypto.randomUUID(), targetId } },
            { onSuccess: (snapshot) => go(snapshot.sessionId, targetId) },
          )
        }
        creating={creating}
        loading={history.isFetching && !history.data}
        hasNextPage={history.hasNextPage}
        isFetchingNextPage={history.isFetchingNextPage}
        onLoadMore={() => void history.fetchNextPage()}
      />
      {open && (error || history.isError) && (
        <div role="alert" className="text-sm text-destructive">
          {t("liveCreator.entry.error")}{" "}
          {history.isError && (
            <button type="button" onClick={() => void history.refetch()}>
              {t("competencies.retry")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
