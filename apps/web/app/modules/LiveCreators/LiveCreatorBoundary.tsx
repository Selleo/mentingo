import { useNavigate, useSearchParams } from "@remix-run/react";
import { isAxiosError } from "axios";
import { Check, LoaderCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useCreatorCommand } from "~/api/mutations/liveCreators/useCreatorCommand";
import { useCreatorSession } from "~/api/queries/liveCreators/useCreatorSession";
import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { Button } from "~/components/ui/button";
import { PersonMessageText } from "~/modules/AiPeople/PersonMessageText";
import { PersonScope } from "~/modules/AiPeople/PersonScope";
import { CourseAuthoringDrawer } from "~/modules/CourseAuthoring/CourseAuthoringDrawer";
import ChatMessage from "~/modules/Courses/Lesson/AiMentorLesson/components/ChatMessage";

import { CreatorHandoffHistory } from "./CreatorHandoffHistory";
import { CreatorSessionProvider } from "./CreatorSessionProvider";
import { CreatorThreadBrowser } from "./CreatorThreadBrowser";

import type { LiveCreatorDomain } from "./liveCreator.types";
import type { ReactNode } from "react";

export function LiveCreatorBoundary({
  domain,
  children,
}: {
  domain: LiveCreatorDomain;
  children: ReactNode;
}) {
  const [params] = useSearchParams();
  const id = params.get("creatorSessionId") ?? "";
  if (!id) return <>{children}</>;
  return (
    <PersonScope surface={domain} scopeId={id}>
      <ConnectedSession key={id} domain={domain} id={id}>
        {children}
      </ConnectedSession>
    </PersonScope>
  );
}
function ConnectedSession({
  domain,
  id,
  children,
}: {
  domain: LiveCreatorDomain;
  id: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useCurrentUser();
  const query = useCreatorSession(domain, id);
  const { mutateAsync: send } = useCreatorCommand(domain, id);
  const denied =
    isAxiosError(query.error) && [401, 403, 404].includes(query.error.response?.status ?? 0);
  const actorMismatch = !!query.data && !user.isPending && query.data.actorId !== user.data?.id;
  if (!query.data || denied || actorMismatch || !user.data) {
    const unavailable = denied || actorMismatch;
    const failure = query.error ?? user.error;
    let message = t("automations.loading");
    if (failure)
      message = getTranslatedApiErrorMessage(failure, t, t("liveCreator.failed"), {
        allowUntranslatedMessage: false,
      });
    if (unavailable) message = t("creator.sessionNotFound");
    return (
      <div
        role="status"
        className="mx-auto flex min-h-32 max-w-3xl items-center justify-center gap-3 px-4 text-sm text-neutral-600"
      >
        {!failure && !unavailable && (
          <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
        )}
        {message}
        {failure && !unavailable && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void query.refetch();
              void user.refetch();
            }}
          >
            {t("competencies.retry")}
          </Button>
        )}
      </div>
    );
  }
  if (query.data.applied) {
    const snapshot = query.data;
    const title = t(`liveCreator.workspace.${domain}`);
    return (
      <CourseAuthoringDrawer
        open
        title={title}
        description={t("liveCreator.changesSaved")}
        background={children}
        headerAction={<CreatorThreadBrowser domain={domain} sessionId={id} title={title} />}
        onOpenChange={(open) => {
          if (!open) navigate(domain === "competencies" ? "/competencies" : "/admin/automations");
        }}
      >
        <section
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users focus and scroll the transcript.
          tabIndex={0}
          aria-label={title}
          className="mx-auto h-full w-full max-w-3xl space-y-4 overflow-y-auto overscroll-contain p-4"
        >
          <CreatorHandoffHistory history={snapshot.handoffHistory} />
          {snapshot.turns.map((turn) => (
            <ChatMessage
              key={turn.id}
              id={turn.id}
              role={turn.role}
              mentions={turn.mentions}
              contentNode={
                turn.role === "user" ? (
                  <PersonMessageText text={turn.text} mentions={turn.mentions} />
                ) : undefined
              }
              content={turn.text}
              aiName={title}
              userName={t("liveCreator.you")}
            />
          ))}
          <p className="flex items-center justify-center gap-1.5 py-2 text-xs text-muted-foreground">
            <Check aria-hidden="true" className="size-3.5" />
            {t("liveCreator.changesSaved")}
          </p>
        </section>
      </CourseAuthoringDrawer>
    );
  }
  return (
    <CreatorSessionProvider
      snapshot={query.data}
      submitEdit={(change, commandId, expectedRevision) =>
        send({ ...change, commandId, expectedRevision, type: "edit" })
      }
    >
      {query.isError && (
        <p role="status" className="px-4 py-2 text-sm">
          {t("liveCreator.reconnect")}{" "}
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            {t("competencies.retry")}
          </button>
        </p>
      )}
      {children}
    </CreatorSessionProvider>
  );
}
