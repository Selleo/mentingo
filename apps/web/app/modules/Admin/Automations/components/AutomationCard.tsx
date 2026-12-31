import { Link } from "@remix-run/react";
import { AUTOMATION_STATUSES, AUTOMATION_STEP_TYPES } from "@repo/shared";
import { useTranslation } from "react-i18next";

import { Badge } from "~/components/ui/badge";
import { Switch } from "~/components/ui/switch";
import { CreatorRecordEntry } from "~/modules/LiveCreators/CreatorRecordEntry";
import { formatLocalizedDate } from "~/utils/formatLocalizedDate";

import { AUTOMATIONS_PAGE_HANDLES } from "../automationsTable.constants";
import { AutomationNodeIcon } from "../Builder/components/automationIcons";
import { useAutomationStatusToggle } from "../hooks/useAutomationStatusToggle";

import { AutomationActionsMenu } from "./AutomationActionsMenu";
import { StatusBadge } from "./StatusBadge";

import type { AutomationDto, AutomationEventDefinition } from "@repo/shared";

type AutomationCardProps = {
  automation: AutomationDto;
  events: AutomationEventDefinition[];
  canEditWithAi?: boolean;
};

const RULE_LABEL_CLASS_NAME =
  "rounded-mds-pill bg-mds-bg-subtle px-mds-8 py-mds-4 font-mds-display text-xs font-semibold uppercase leading-none tracking-[var(--mds-text-label-tracking)] text-mds-text-body";

/** One automation as a rule: when something happens, then send these emails. */
export function AutomationCard({ automation, events, canEditWithAi = false }: AutomationCardProps) {
  const { t, i18n } = useTranslation();
  const { isEnabled, canToggle, isPending, toggle } = useAutomationStatusToggle(automation);

  // The switch already shows on and off; only the other states need a badge.
  const isSwitchStatus = isEnabled || automation.status === AUTOMATION_STATUSES.DISABLED;
  // An enabled automation keeps running its applied rule until the edits are applied.
  const { steps } = (isEnabled ? (automation.appliedDefinition ?? automation) : automation)
    .workflow;
  const hasUnappliedEdits = automation.hasUnappliedChanges && automation.appliedDefinition !== null;
  const eventKind = steps.flatMap((step) =>
    step.type === AUTOMATION_STEP_TYPES.TRIGGER ? [step.config.eventKind] : [],
  )[0];
  const emailCount = steps.filter((step) => step.type === AUTOMATION_STEP_TYPES.SEND_EMAIL).length;
  const eventLabel = events.find(({ kind }) => kind === eventKind)?.label;

  return (
    <li
      data-testid={AUTOMATIONS_PAGE_HANDLES.row(automation.id)}
      className="group/ai relative flex flex-wrap items-center gap-mds-16 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24 transition-colors duration-mds-control hover:border-primary-300"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-mds-button bg-primary-100 text-primary-700">
        <AutomationNodeIcon eventKind={eventKind ?? undefined} />
      </span>
      <div className="min-w-0 flex-1 basis-64">
        <div className="flex flex-wrap items-center gap-mds-8">
          <h2 className="min-w-0 break-words font-mds-display text-lg font-semibold leading-snug text-mds-text">
            {/* The link covers the card; the switch and menu sit above it. */}
            <Link
              to={`/admin/automations/${automation.id}`}
              className="after:absolute after:inset-0 after:rounded-mds-card focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[color:var(--mds-color-focus-outline)]"
            >
              {automation.name}
            </Link>
          </h2>
          {!isSwitchStatus && <StatusBadge status={automation.status} />}
          {hasUnappliedEdits && (
            <Badge variant="secondary" data-testid={AUTOMATIONS_PAGE_HANDLES.UNAPPLIED_BADGE}>
              {t("automations.unapplied")}
            </Badge>
          )}
        </div>
        {automation.description.trim() && (
          <p className="mt-mds-4 line-clamp-2 text-sm text-mds-text-muted">
            {automation.description}
          </p>
        )}
        <dl className="mt-mds-12 flex flex-wrap items-center gap-x-mds-16 gap-y-mds-8 text-sm text-mds-text-body">
          <div className="flex items-center gap-mds-8">
            <dt className={RULE_LABEL_CLASS_NAME}>{t("automationView.card.when")}</dt>
            <dd>
              {eventKind
                ? (eventLabel ?? "—")
                : t("automationView.newAutomation.triggerPlaceholder")}
            </dd>
          </div>
          {emailCount > 0 && (
            <div className="flex items-center gap-mds-8">
              <dt className={RULE_LABEL_CLASS_NAME}>{t("automationView.card.then")}</dt>
              <dd data-testid={AUTOMATIONS_PAGE_HANDLES.EMAIL_COUNT}>
                {t("automationView.table.emailCount", { count: emailCount })}
              </dd>
            </div>
          )}
        </dl>
      </div>
      <div className="relative ml-auto flex items-center gap-mds-12">
        <span className="hidden whitespace-nowrap text-xs text-mds-text-muted lg:inline">
          {t("automationView.table.updatedAt")}:{" "}
          {formatLocalizedDate(i18n.language, automation.updatedAt, "d MMM yyyy")}
        </span>
        <Switch
          checked={isEnabled}
          disabled={isPending || !canToggle}
          onCheckedChange={toggle}
          title={automation.hasUnappliedChanges ? t("automations.unapplied") : undefined}
          aria-label={t("automationView.card.active", { name: automation.name })}
        />
        {canEditWithAi && (
          <CreatorRecordEntry
            domain="automations"
            kind="automation"
            id={automation.id}
            label={automation.name}
            disabled={automation.status === AUTOMATION_STATUSES.ARCHIVED}
          />
        )}
        <AutomationActionsMenu automation={automation} />
      </div>
    </li>
  );
}
