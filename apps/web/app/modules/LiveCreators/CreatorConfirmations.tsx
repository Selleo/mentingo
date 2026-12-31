import { useTranslation } from "react-i18next";

import { Checkbox } from "~/components/ui/checkbox";

export type CreatorConfirmation = { id: string; label: string; detail?: string };

/** Consequences the author has to accept one by one before the draft can be applied. */
export function CreatorConfirmations({
  confirmations,
  confirmed,
  disabled,
  onChange,
}: {
  confirmations: CreatorConfirmation[];
  confirmed: string[];
  disabled: boolean;
  onChange: (confirmed: string[]) => void;
}) {
  const { t } = useTranslation();
  if (!confirmations.length) return null;
  return (
    <section>
      <h3 className="text-xs font-semibold text-mds-text-muted">
        {t("liveCreator.reviewing.confirmTitle")}
      </h3>
      <ul className="mt-mds-8 space-y-mds-8">
        {confirmations.map(({ id, label, detail }) => (
          <li key={id}>
            <label className="flex cursor-pointer items-start gap-mds-8 text-sm leading-5 text-mds-text">
              <Checkbox
                className="mt-0.5"
                aria-label={label}
                checked={confirmed.includes(id)}
                disabled={disabled}
                onCheckedChange={(checked) =>
                  onChange(
                    checked === true
                      ? [...confirmed, id]
                      : confirmed.filter((entry) => entry !== id),
                  )
                }
              />
              <span className="min-w-0">
                {label}
                {detail && (
                  <span className="block text-xs leading-5 text-mds-text-muted">{detail}</span>
                )}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
