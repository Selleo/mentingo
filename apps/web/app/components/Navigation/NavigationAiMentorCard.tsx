import { Link } from "@remix-run/react";
import { PERMISSIONS } from "@repo/shared";
import { Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useAIConfigured } from "~/api/queries/useAIConfigured";
import { usePermissions } from "~/hooks/usePermissions";

import { NAVIGATION_HANDLES } from "../../../e2e/data/navigation/handles";

type NavigationAiMentorCardProps = {
  onNavigate: () => void;
};

/** Shortcut to an AI Mentor practice at the bottom of the sidebar. */
export function NavigationAiMentorCard({ onNavigate }: NavigationAiMentorCardProps) {
  const { t } = useTranslation();
  const { hasAccess: canUseAi } = usePermissions({ required: PERMISSIONS.AI_USE });
  const { data: aiConfiguration } = useAIConfigured();

  if (!canUseAi || !aiConfiguration?.enabled) return null;

  return (
    <section className="mt-mds-12 shrink-0 rounded-mds-card bg-brand p-mds-16 text-contrast 2xl:mt-auto">
      <Sparkles className="size-mds-icon-md" aria-hidden />
      <h2 className="mt-mds-12 font-mds-display text-sm font-semibold">
        {t("navigationSideBar.aiMentorCard.title")}
      </h2>
      <p className="mt-mds-4 text-xs leading-relaxed">
        {t("navigationSideBar.aiMentorCard.description")}
      </p>
      <Link
        to="/ai-mentor/practice/new"
        onClick={onNavigate}
        data-testid={NAVIGATION_HANDLES.AI_MENTOR_CARD_LINK}
        className="mt-mds-16 flex h-mds-button-height-compact items-center justify-center rounded-mds-button bg-white px-mds-12 text-center font-mds-display text-mds-button-sm font-semibold uppercase tracking-[var(--mds-text-label-tracking)] text-primary-800 transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
      >
        {t("navigationSideBar.aiMentorCard.action")}
      </Link>
    </section>
  );
}
