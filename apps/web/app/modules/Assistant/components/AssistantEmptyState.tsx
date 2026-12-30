import { BookOpen, Lightbulb, Search } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

const STARTERS = [
  { key: "find", icon: Search },
  { key: "learn", icon: BookOpen },
  { key: "understand", icon: Lightbulb },
] as const;

export function AssistantWelcome() {
  const { t } = useTranslation();

  return (
    <div className="mx-auto max-w-lg px-mds-16 pb-mds-16 text-center">
      <h2 className="font-mds-display text-2xl font-semibold text-mds-text">
        {t("assistant.welcome")}
      </h2>
      <p className="mt-mds-8 text-sm text-mds-text-muted">{t("assistant.intro")}</p>
    </div>
  );
}

type AssistantStartersProps = {
  onSelect: (text: string) => void;
  className?: string;
};

/** Example questions that fill the message box. */
export function AssistantStarters({ onSelect, className }: AssistantStartersProps) {
  const { t } = useTranslation();

  return (
    <div className={cn("flex flex-wrap justify-center gap-mds-8 px-mds-16", className)}>
      {STARTERS.map(({ key, icon: StarterIcon }) => (
        <button
          key={key}
          type="button"
          onClick={() => onSelect(t(`assistant.starters.${key}.prompt`))}
          className="inline-flex items-center gap-mds-8 rounded-mds-pill border border-mds-border bg-mds-bg-surface px-mds-16 py-mds-8 text-left text-sm text-mds-text-body transition-colors duration-mds-control hover:border-primary-300 hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
        >
          <StarterIcon className="size-4 shrink-0 text-primary-700" aria-hidden />
          {t(`assistant.starters.${key}.label`)}
        </button>
      ))}
    </div>
  );
}
