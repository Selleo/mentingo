import { Bot, MessagesSquare } from "lucide-react";
import { useTranslation } from "react-i18next";

import { matchesRequirement } from "~/common/permissions/permission.utils";
import { ViewSwitch } from "~/components/ViewSwitch/ViewSwitch";
import { routeAccessConfig } from "~/config/routeAccessConfig";
import { usePermissions } from "~/hooks/usePermissions";

import { ASSISTANT_HANDLES } from "../../../../e2e/data/assistant/handles";

type AiView = "chat" | "conversations";

/** Switches between a person's own chat and everyone's conversations, which share one menu entry. */
export function AiViewSwitch({ active }: { active: AiView }) {
  const { t } = useTranslation();
  const { permissions } = usePermissions();

  if (!matchesRequirement(permissions, routeAccessConfig["admin/ai-conversations"])) return null;

  return (
    <ViewSwitch<AiView>
      label={t("navigationSideBar.aiAssistant")}
      active={active}
      options={[
        {
          view: "chat",
          path: "/assistant",
          label: t("assistant.views.chat"),
          Icon: Bot,
          testId: ASSISTANT_HANDLES.viewOption("chat"),
        },
        {
          view: "conversations",
          path: "/admin/ai-conversations",
          label: t("assistant.views.conversations"),
          Icon: MessagesSquare,
          testId: ASSISTANT_HANDLES.viewOption("conversations"),
        },
      ]}
      transitionName="ai-view-switch"
      className="w-fit"
    />
  );
}
