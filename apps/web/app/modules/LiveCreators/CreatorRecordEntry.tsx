import { useNavigate, useSearchParams } from "@remix-run/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useOpenLiveCreator } from "~/api/mutations/liveCreators/useOpenLiveCreator";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { useToast } from "~/components/ui/use-toast";
import { cn } from "~/lib/utils";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { CreatorAskMenu } from "./CreatorAskMenu";
import { REVEAL_ON_HOVER } from "./creatorReveal";
import { creatorSessionPath } from "./creatorSessionPath";

import type { LiveCreatorDomain, LiveCreatorItem } from "./liveCreator.types";

/** Asks AI about one saved record. The conversation starts only once there is a request to send. */
export function CreatorRecordEntry({
  domain,
  kind,
  id,
  label,
  className,
  disabled,
}: {
  domain: LiveCreatorDomain;
  kind: LiveCreatorItem["kind"];
  id: string;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const language = useLanguageStore((state) => state.language);
  const [commandId] = useState(() => crypto.randomUUID());
  const { mutate: open, isPending } = useOpenLiveCreator();
  const start = (text: string) =>
    open(
      { domain, input: { language, brief: "", targetId: id, commandId } },
      {
        onSuccess: ({ sessionId }) =>
          navigate(creatorSessionPath(domain, sessionId, id, searchParams.get("tab")), {
            state: { firstRequest: { about: { id, label }, text } },
          }),
        onError: (cause) =>
          toast({
            variant: "destructive",
            description: getTranslatedApiErrorMessage(cause, t, t("liveCreator.entry.error"), {
              allowUntranslatedMessage: false,
            }),
          }),
      },
    );
  return (
    <CreatorAskMenu
      label={label}
      title={t("liveCreator.entry.edit")}
      kind={kind}
      pending={isPending}
      disabled={disabled}
      testId={`creator-record-entry-${id}`}
      className={cn(REVEAL_ON_HOVER, className)}
      onSend={start}
    />
  );
}
