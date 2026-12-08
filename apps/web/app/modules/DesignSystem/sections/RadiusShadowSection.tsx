import { cn } from "~/lib/utils";
import { designTokensTheme } from "~/styles/design-tokens";

import { GroupHeader } from "../components/SectionHeader";
import { useCssVariables } from "../hooks/useCssVariables";

const RADIUS_NAMES = Object.keys(designTokensTheme.borderRadius);
const RADIUS_VARIABLES = RADIUS_NAMES.map((name) => `--mds-radius-${name.replace(/^mds-/, "")}`);

// Class names are written out in full so Tailwind generates them.
const SHADOWS = [
  { className: "shadow-sm", usage: "Pola, drobne przyciski." },
  { className: "shadow", usage: "Elementy list, małe karty." },
  { className: "shadow-md", usage: "Karty, pasek zakładek na telefonie." },
  { className: "shadow-lg", usage: "Unoszące się panele." },
  { className: "shadow-xl", usage: "Menu, popovery, szuflada nawigacji." },
  { className: "shadow-2xl", usage: "Okna dialogowe." },
  { className: "drop-shadow-primary", usage: "Cień kształtu (filter), np. ilustracji." },
  {
    className: "drop-shadow-card",
    usage:
      "Kafle panelu głównego. Wartość ma 4 długości, a filter drop-shadow() przyjmuje 3, więc przeglądarka jej nie rysuje (tak samo jak na main).",
  },
  { className: "shadow-mds-focus-ring", usage: "Fokus pól i checkboxów." },
];

export const RadiusShadowSection = () => {
  const radii = useCssVariables(RADIUS_VARIABLES);

  return (
    <div className="flex flex-col gap-y-mds-64">
      <section className="flex flex-col gap-y-mds-24">
        <GroupHeader
          heading="Promienie"
          description="Karty i kafle widżetów to rounded-mds-card (12 px na każdej szerokości). Część promieni rośnie od 1280 px."
        />
        <ul className="grid grid-cols-2 gap-mds-16 sm:grid-cols-3 xl:grid-cols-4">
          {RADIUS_NAMES.map((name, index) => {
            const variable = RADIUS_VARIABLES[index];
            return (
              <li key={name} className="flex flex-col gap-y-mds-12">
                <div
                  className="h-mds-96 border border-primary-300 bg-primary-100"
                  style={{ borderRadius: `var(${variable})` }}
                />
                <code className="font-mono text-xs text-mds-text">rounded-{name}</code>
                <span className="body-sm text-mds-text-body">{radii[variable] || "—"}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-y-mds-24">
        <GroupHeader
          heading="Cienie"
          description="Aplikacja używa skali cieni Tailwind. Tokeny mds mają tylko ring fokusu."
        />
        <ul className="grid grid-cols-1 gap-mds-24 sm:grid-cols-2 xl:grid-cols-3">
          {SHADOWS.map((shadow) => (
            <li key={shadow.className} className="flex flex-col gap-y-mds-12">
              <div
                className={cn(
                  "h-mds-96 rounded-mds-inner border border-mds-border bg-mds-bg-surface",
                  shadow.className,
                )}
              />
              <code className="font-mono text-xs text-mds-text">{shadow.className}</code>
              <span className="body-sm text-mds-text-body">{shadow.usage}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
