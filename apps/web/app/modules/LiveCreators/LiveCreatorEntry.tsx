import { useNavigate } from "@remix-run/react";
import {
  ArrowRight,
  BookOpen,
  CircleAlert,
  LoaderCircle,
  MessagesSquare,
  Paperclip,
  Signpost,
  Sparkles,
  Workflow,
} from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useOpenLiveCreator } from "~/api/mutations/liveCreators/useOpenLiveCreator";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { Button } from "~/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { AI_COURSE_CREATION_PATH } from "~/modules/Admin/AddCourse/utils/addCourseOrigin";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import type { LiveCreatorDomain } from "./liveCreator.types";

type EntryDomain = LiveCreatorDomain | "courses";

export function LiveCreatorEntry({
  domain,
  brief = "",
  threadId,
  messageId,
  targetId,
  disabled,
}: {
  domain: EntryDomain;
  brief?: string;
  threadId?: string;
  messageId?: string;
  targetId?: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const language = useLanguageStore((state) => state.language);
  const [commandId] = useState(() => crypto.randomUUID());
  const [pendingSourceFocus, setPendingSourceFocus] = useState(false);
  const { mutate: open, isPending, error } = useOpenLiveCreator();
  function start(sourceFocus = false) {
    if (domain === "courses") {
      navigate(AI_COURSE_CREATION_PATH, {
        state: { creatorBrief: brief, threadId, messageId, sourceFocus },
      });
      return;
    }
    setPendingSourceFocus(sourceFocus);
    open(
      { domain, input: { language, brief, threadId, messageId, targetId, commandId } },
      {
        onSuccess: (snapshot) => {
          const params = new URLSearchParams({ creatorSessionId: snapshot.sessionId });
          let path = "/competencies";
          if (domain === "competencies") {
            params.set("tab", "setup");
            params.set("section", "competencies");
          } else path = "/admin/automations/" + (targetId ?? "new");
          navigate(path + "?" + params.toString(), { state: { sourceFocus } });
        },
      },
    );
  }
  const errorMessage = error
    ? getTranslatedApiErrorMessage(error, t, t("liveCreator.entry.error"), {
        allowUntranslatedMessage: false,
      })
    : undefined;

  if (threadId) {
    const pendingAction = pendingSourceFocus ? "attach" : "open";
    return (
      <CreatorHandoff
        domain={domain}
        disabled={disabled}
        pendingAction={isPending ? pendingAction : undefined}
        errorMessage={errorMessage}
        onOpen={() => start()}
        onAttach={() => start(true)}
      />
    );
  }

  const label = targetId ? t("liveCreator.entry.edit") : t("adminCourseTypeSelector.ai.title");
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        className="gap-2"
        variant={targetId ? "outline" : "primary"}
        data-testid={`creator-entry-${domain}`}
        aria-busy={isPending}
        disabled={disabled || isPending}
        onClick={() => start()}
      >
        {isPending ? (
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
        ) : (
          <Sparkles aria-hidden className="size-4" />
        )}
        {label}
      </Button>
      {errorMessage && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

function CreatorHandoff({
  domain,
  disabled,
  pendingAction,
  errorMessage,
  onOpen,
  onAttach,
}: {
  domain: EntryDomain;
  disabled?: boolean;
  pendingAction?: "open" | "attach";
  errorMessage?: string;
  onOpen: () => void;
  onAttach: () => void;
}) {
  const { t } = useTranslation();
  const historyId = useId();
  const errorId = useId();
  const busy = Boolean(pendingAction);
  const DomainIcon = match(domain)
    .with("courses", () => BookOpen)
    .with("competencies", () => Signpost)
    .with("automations", () => Workflow)
    .exhaustive();
  const title = t(`liveCreator.entry.handoff.${domain}`);
  const attachLabel = t("liveCreator.entry.handoff.attach");
  const describedBy = errorMessage ? `${historyId} ${errorId}` : historyId;

  return (
    <div className="mt-3 w-full max-w-md">
      <div
        role="group"
        aria-label={title}
        aria-busy={busy}
        className={cn(
          "flex items-stretch overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm transition-colors",
          "focus-within:border-primary-400 hover:border-primary-300",
          "dark:border-neutral-800 dark:bg-neutral-950",
          errorMessage && "border-error-300 hover:border-error-300",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          data-testid={`creator-entry-${domain}`}
          aria-describedby={describedBy}
          disabled={disabled || busy}
          onClick={onOpen}
          className={cn(
            "group h-auto min-w-0 flex-1 justify-start gap-3 whitespace-normal rounded-none px-3 py-2.5 text-left",
            "hover:bg-primary-50 focus-visible:ring-inset focus-visible:ring-offset-0",
            "dark:hover:bg-neutral-900",
          )}
        >
          <span
            aria-hidden
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300"
          >
            <DomainIcon className="size-[18px]" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold leading-5 text-neutral-950 dark:text-neutral-50">
              {title}
            </span>
            <span
              id={historyId}
              className="flex items-center gap-1.5 text-xs font-normal leading-4 text-neutral-600 dark:text-neutral-400"
            >
              <MessagesSquare aria-hidden className="size-3 shrink-0" />
              <span className="min-w-0">{t("liveCreator.entry.handoff.history")}</span>
            </span>
          </span>
          {pendingAction === "open" ? (
            <LoaderCircle
              aria-hidden
              className="size-4 shrink-0 animate-spin text-primary-700 motion-reduce:animate-none"
            />
          ) : (
            <ArrowRight
              aria-hidden
              className="size-4 shrink-0 text-primary-700 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none dark:text-primary-300"
            />
          )}
        </Button>
        <TooltipProvider delayDuration={300}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                aria-label={attachLabel}
                data-testid={`creator-entry-${domain}-attach`}
                disabled={disabled || busy}
                onClick={onAttach}
                className={cn(
                  "h-auto w-12 shrink-0 rounded-none border-l border-neutral-200 px-0 text-neutral-700",
                  "hover:bg-primary-50 hover:text-primary-700 focus-visible:ring-inset focus-visible:ring-offset-0",
                  "dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-900",
                )}
              >
                {pendingAction === "attach" ? (
                  <LoaderCircle
                    aria-hidden
                    className="size-4 animate-spin motion-reduce:animate-none"
                  />
                ) : (
                  <Paperclip aria-hidden className="size-4" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">{attachLabel}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
      {errorMessage && (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 flex items-start gap-1.5 text-xs leading-4 text-destructive"
        >
          <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          <span className="min-w-0">{errorMessage}</span>
        </p>
      )}
    </div>
  );
}
