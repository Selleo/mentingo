import { ArrowUpLeft } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";

import type { LiveCreatorDomain } from "./liveCreator.types";

const STARTERS = ["first", "second", "third"] as const;

/** Opens an empty conversation with requests that work, each ready to adjust before sending. */
export function CreatorStarters({
  domain,
  editing,
  onPick,
}: {
  domain: LiveCreatorDomain;
  editing: boolean;
  onPick: (instruction: string) => void;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const mode = editing ? "edit" : "create";
  return (
    <div className="pt-mds-24">
      <h2 className="h6 text-mds-text">{t(`liveCreator.workspace.${domain}Welcome`)}</h2>
      <p className="body-sm mt-mds-4 text-mds-text-muted">
        {t(`liveCreator.workspace.${domain}Hint`)}
      </p>
      <h3 id={titleId} className="details-md mt-mds-24 text-mds-text-muted">
        {t("liveCreator.starters.title")}
      </h3>
      <ul aria-labelledby={titleId} className="-mx-mds-8 mt-mds-4">
        {STARTERS.map((starter) => {
          const instruction = t(`liveCreator.starters.${domain}.${mode}.${starter}`);
          return (
            <li key={starter}>
              <button
                type="button"
                className="flex w-full items-start gap-mds-8 rounded-mds-field-sm p-mds-8 text-left text-sm leading-5 text-mds-text-body transition-colors hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
                onClick={() => onPick(instruction)}
              >
                <span className="min-w-0 flex-1">{instruction}</span>
                <ArrowUpLeft aria-hidden className="mt-0.5 size-4 shrink-0 text-primary-700" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
