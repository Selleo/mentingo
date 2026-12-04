import { designTokensTheme } from "~/styles/design-tokens";

import { GroupHeader } from "../components/SectionHeader";
import { useCssVariables } from "../hooks/useCssVariables";

const DURATION_NAMES = Object.keys(designTokensTheme.transitionDuration);
const EASING_NAMES = Object.keys(designTokensTheme.transitionTimingFunction);

const DURATION_VARIABLES = DURATION_NAMES.map(
  (name) => `--mds-duration-${name.replace(/^mds-/, "")}`,
);
const EASING_VARIABLES = EASING_NAMES.map((name) => `--mds-ease-${name.replace(/^mds-/, "")}`);
const MOTION_VARIABLES = [...DURATION_VARIABLES, ...EASING_VARIABLES];

const DURATION_USAGE: Record<string, string> = {
  "mds-control": "Hover, zmiana koloru.",
  "mds-element": "Rozwinięcie opisu, obrót ikony.",
  "mds-enter-short": "Wejście bloku.",
  "mds-enter-long": "Dłuższe wejście bloku.",
};

const EASING_USAGE: Record<string, string> = {
  "mds-out": "Domyślna dla hoverów.",
  "mds-brand": "Wejścia i przesunięcia.",
};

type MotionRowProps = {
  utility: string;
  value: string | undefined;
  usage: string | undefined;
  duration: string;
  easing: string;
};

const MotionRow = ({ utility, value, usage, duration, easing }: MotionRowProps) => (
  <li className="group grid grid-cols-1 items-center gap-mds-16 rounded-mds-inner border border-mds-border bg-mds-bg-surface p-mds-16 md:grid-cols-[14rem_minmax(0,1fr)]">
    <div className="flex flex-col gap-y-mds-4">
      <code className="font-mono text-xs text-mds-text">{utility}</code>
      <span className="body-sm text-mds-text-body">
        {value || "—"}
        {usage && ` · ${usage}`}
      </span>
    </div>
    <div className="relative h-mds-24 overflow-hidden rounded-mds-pill bg-mds-bg-subtle">
      <div
        className="absolute inset-y-0 left-0 w-mds-24 rounded-mds-pill bg-primary-500 transition-[left] group-hover:left-[calc(100%-var(--mds-space-24))]"
        style={{ transitionDuration: duration, transitionTimingFunction: easing }}
      />
    </div>
  </li>
);

export const MotionSection = () => {
  const values = useCssVariables(MOTION_VARIABLES);

  return (
    <div className="flex flex-col gap-y-mds-64">
      <section className="flex flex-col gap-y-mds-24">
        <GroupHeader
          heading="Czas trwania"
          description="Klasy duration-mds-*. Demo używa krzywej mds-out."
        />
        <ul className="flex flex-col gap-y-mds-12">
          {DURATION_NAMES.map((name, index) => (
            <MotionRow
              key={name}
              utility={`duration-${name}`}
              value={values[DURATION_VARIABLES[index]]}
              usage={DURATION_USAGE[name]}
              duration={`var(${DURATION_VARIABLES[index]})`}
              easing="var(--mds-ease-out)"
            />
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-y-mds-24">
        <GroupHeader
          heading="Krzywe"
          description="Klasy ease-mds-*. Demo trwa 700 ms, żeby różnica była widoczna."
        />
        <ul className="flex flex-col gap-y-mds-12">
          {EASING_NAMES.map((name, index) => (
            <MotionRow
              key={name}
              utility={`ease-${name}`}
              value={values[EASING_VARIABLES[index]]}
              usage={EASING_USAGE[name]}
              duration="var(--mds-duration-enter-long)"
              easing={`var(${EASING_VARIABLES[index]})`}
            />
          ))}
        </ul>
      </section>
    </div>
  );
};
