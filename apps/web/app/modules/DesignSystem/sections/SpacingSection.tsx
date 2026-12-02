import { breakpoints, designTokensTheme } from "~/styles/design-tokens";

import { GroupHeader } from "../components/SectionHeader";
import { useCssVariables } from "../hooks/useCssVariables";

const SPACING_STEP_PATTERN = /^mds-(\d+)$/;

const SPACING_STEPS = Object.keys(designTokensTheme.spacing).flatMap((key) => {
  const step = key.match(SPACING_STEP_PATTERN)?.[1];
  return step ? [step] : [];
});

const GRID_VARIABLES = ["--mds-grid-columns", "--mds-grid-gutter", "--mds-grid-margin"] as const;

export const SpacingSection = () => {
  const grid = useCssVariables(GRID_VARIABLES);

  return (
    <div className="flex flex-col gap-y-mds-64">
      <section className="flex flex-col gap-y-mds-24">
        <GroupHeader
          heading="Odstępy"
          description="Używaj klas z prefiksem mds, np. p-mds-24, gap-mds-16, mt-mds-12."
        />
        <ul className="flex flex-col gap-y-mds-12">
          {SPACING_STEPS.map((step) => (
            <li
              key={step}
              className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-mds-16"
            >
              <code className="font-mono text-xs text-mds-text-muted">mds-{step}</code>
              <div className="flex min-w-0 items-center gap-mds-12">
                <div
                  className="h-mds-16 max-w-full shrink-0 rounded-mds-control bg-primary-300"
                  style={{ width: `var(--mds-space-${step})` }}
                />
                <span className="body-sm text-mds-text-body">{step} px</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-y-mds-24">
        <GroupHeader
          heading="Siatka kolumn"
          description="Wartości dla obecnej szerokości okna. Zmień rozmiar okna, żeby zobaczyć kolejne progi."
        />
        <dl className="grid grid-cols-1 gap-mds-16 sm:grid-cols-3">
          {GRID_VARIABLES.map((variable) => (
            <div
              key={variable}
              className="flex flex-col gap-y-mds-4 rounded-mds-inner border border-mds-border bg-mds-bg-surface p-mds-24"
            >
              <dt className="font-mono text-xs text-mds-text-muted">{variable}</dt>
              <dd className="h5 text-mds-text">{grid[variable] || "—"}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col gap-y-mds-24">
        <GroupHeader heading="Progi (breakpoints)" description="min-width, np. md:grid-cols-2." />
        <ul className="grid grid-cols-2 gap-mds-12 sm:grid-cols-4 xl:grid-cols-7">
          {Object.entries(breakpoints).map(([name, width]) => (
            <li
              key={name}
              className="flex flex-col gap-y-mds-4 rounded-mds-inner border border-mds-border bg-mds-bg-surface px-mds-16 py-mds-12"
            >
              <code className="font-mono text-xs text-mds-text">{name}</code>
              <span className="body-sm text-mds-text-body">{width}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
