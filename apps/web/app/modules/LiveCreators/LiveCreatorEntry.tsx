import { useNavigate } from "@remix-run/react";
import { Paperclip, Sparkles } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useOpenLiveCreator } from "~/api/mutations/liveCreators/useOpenLiveCreator";
import { Button } from "~/components/ui/button";
import { AI_COURSE_CREATION_PATH } from "~/modules/Admin/AddCourse/utils/addCourseOrigin";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import type { LiveCreatorDomain } from "./liveCreator.types";

export function LiveCreatorEntry({
  domain,
  brief = "",
  threadId,
  messageId,
  targetId,
  disabled,
}: {
  domain: LiveCreatorDomain | "courses";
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
  const { mutate: open, isPending, isError } = useOpenLiveCreator();
  function start(sourceFocus = false) {
    if (domain === "courses") {
      navigate(AI_COURSE_CREATION_PATH, {
        state: { creatorBrief: brief, threadId, messageId, sourceFocus },
      });
      return;
    }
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
  return (
    <div>
      <Button size="sm" variant="outline" disabled={disabled || isPending} onClick={() => start()}>
        <Sparkles className="size-4" />
        {t("liveCreator.open")}
      </Button>
      {threadId && (
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled || isPending}
          onClick={() => start(true)}
        >
          <Paperclip className="size-4" />
          {t("liveCreator.files")}
        </Button>
      )}
      {isError && <p role="alert">{t("liveCreator.failed")}</p>}
    </div>
  );
}
