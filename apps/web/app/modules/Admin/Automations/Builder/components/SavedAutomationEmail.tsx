import { PERMISSIONS } from "@repo/shared";
import { Mail } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useAutomationTemplates } from "~/api/queries/useAutomationTemplates";
import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { useEmailTemplate } from "~/api/queries/useEmailTemplate";
import { hasPermission } from "~/common/permissions/permission.utils";
import { EMAIL_TEMPLATE_LIST_PATH } from "~/modules/Admin/EmailTemplates/emailTemplates.constants";
import { CreatorEmail } from "~/modules/LiveCreators/CreatorEmail";

import { serializeAutomationTemplateReference } from "../utils/templateReference";

import type { AutomationTemplateReference } from "@repo/shared";

export function SavedAutomationEmail({ reference }: { reference: AutomationTemplateReference }) {
  const { t } = useTranslation();
  const { data: user } = useCurrentUser();
  const allowed = hasPermission(user?.permissions, PERMISSIONS.EMAIL_TEMPLATE_MANAGE);
  const { data: template } = useEmailTemplate(
    allowed && reference.type === "custom" ? reference.id : undefined,
    allowed && reference.type === "builtin" ? reference.key : undefined,
  );
  const options = useAutomationTemplates();
  const option = options.data?.find(
    (candidate) =>
      serializeAutomationTemplateReference(candidate.reference) ===
      serializeAutomationTemplateReference(reference),
  );
  if (!allowed || !template) {
    if (!option) return null;
    return (
      <div className="flex items-start gap-2 border-t border-neutral-100 px-3.5 py-3 text-sm text-neutral-800">
        <Mail className="mt-1 size-4 shrink-0 text-primary-700" aria-hidden="true" />
        <div>
          <p className="text-xs text-neutral-600">{t("liveCreator.kind.emailTemplate")}</p>
          <p className="break-words font-medium">{option.name}</p>
        </div>
      </div>
    );
  }
  const resource = reference.type === "custom" ? reference.id : "defaults/" + reference.key;
  return (
    <CreatorEmail
      embedded
      href={EMAIL_TEMPLATE_LIST_PATH + "/" + resource}
      savedVariables={template.variables}
      item={{
        id: template.id ?? resource,
        kind: "emailTemplate",
        value: {
          name: template.name,
          subject: template.subject,
          baseLanguage: template.baseLanguage,
          content: template.content,
          placeholders: option?.placeholders ?? [],
        },
      }}
    />
  );
}
