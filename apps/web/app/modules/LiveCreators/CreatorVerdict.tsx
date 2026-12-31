import { CircleCheck, LoaderCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

export type CreatorBlocker = {
  message: string;
  places: { id?: string; label: string }[];
};

/** The first thing to read before applying: whether it is possible, or what has to be fixed. */
export function CreatorVerdict({
  state,
  blockers,
  onShow,
  failure,
}: {
  state: "checking" | "failed" | "blocked" | "ready";
  blockers: CreatorBlocker[];
  onShow: (id: string) => void;
  /** Why the check failed, when the author can do something about it. */
  failure?: string;
}) {
  const { t } = useTranslation();
  const Icon = state === "checking" ? LoaderCircle : CircleCheck;
  const hasProblem = state === "blocked" || state === "failed";
  return (
    <section
      role={hasProblem ? "alert" : "status"}
      data-testid={`live-creator-verdict-${state}`}
      className="flex items-start gap-mds-8"
    >
      {!hasProblem && (
        <Icon
          aria-hidden
          className={cn("mt-0.5 size-4 shrink-0 text-mds-text-muted", {
            "motion-safe:animate-spin": state === "checking",
            "text-success-700": state === "ready",
          })}
        />
      )}
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold leading-5 text-mds-text">
          {t(`liveCreator.reviewing.verdict.${failure ? "blocked" : state}`)}
        </h3>
        {state === "failed" && (
          <p className="mt-mds-4 text-sm leading-5 text-mds-text-body">
            {failure ?? t("liveCreator.reviewing.verdict.failedDescription")}
          </p>
        )}
        {state === "blocked" && (
          <>
            <ul className="mt-mds-4 space-y-mds-8 text-sm leading-5 text-mds-text-body">
              {blockers.map(({ message, places }) => (
                <li key={message}>
                  {message}
                  {places.map(({ id, label }) =>
                    id ? (
                      <button
                        type="button"
                        key={id + label}
                        className="mt-mds-4 block text-left text-xs font-semibold leading-5 text-primary-700 underline-offset-2 hover:underline"
                        onClick={() => onShow(id)}
                      >
                        {label}
                      </button>
                    ) : (
                      <span key={label} className="block text-xs leading-5 text-mds-text-muted">
                        {label}
                      </span>
                    ),
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
