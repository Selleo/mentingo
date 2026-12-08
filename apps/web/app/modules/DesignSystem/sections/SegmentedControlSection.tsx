import { BookOpen, Folder, LayoutGrid, List, Route } from "lucide-react";
import { useState } from "react";

import {
  getSegmentedControlItemClassName,
  SegmentedControlCount,
  segmentedControlClassName,
} from "~/components/ui/segmented-control";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

import type { LucideIcon } from "lucide-react";

type SegmentOption = { value: string; label: string; Icon: LucideIcon; count?: number };

type SegmentedExampleProps = {
  label: string;
  options: SegmentOption[];
  defaultValue: string;
};

// Demo only: buttons with aria-pressed. In the app the options are usually links to views.
const SegmentedExample = ({ label, options, defaultValue }: SegmentedExampleProps) => {
  const [selected, setSelected] = useState(defaultValue);

  return (
    <div role="group" aria-label={label} className={segmentedControlClassName}>
      {options.map(({ value, label: optionLabel, Icon, count }) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === selected}
          onClick={() => setSelected(value)}
          className={getSegmentedControlItemClassName(value === selected)}
        >
          <Icon aria-hidden />
          {optionLabel}
          {count !== undefined && <SegmentedControlCount>{count}</SegmentedControlCount>}
        </button>
      ))}
    </div>
  );
};

const VIEW_OPTIONS: SegmentOption[] = [
  { value: "catalogue", label: "Katalog", Icon: LayoutGrid },
  { value: "table", label: "Tabela", Icon: List },
];

const COUNTED_OPTIONS: SegmentOption[] = [
  { value: "catalogue", label: "Katalog", Icon: BookOpen },
  { value: "courses", label: "Zarządzanie kursami", Icon: Folder, count: 11 },
  { value: "paths", label: "Ścieżki rozwoju", Icon: Route, count: 3 },
];

export const SegmentedControlSection = () => (
  <section className="flex flex-col gap-y-mds-24">
    <GroupHeader
      heading="Warianty"
      description="Biały pasek z obrysem --mds-color-border i promieniem karty, wysoki na 46 px jak duży przycisk (lg); opcje wypełniają jego wnętrze. Tekst ma 14 px / 600 w każdym stanie, więc pasek nie zmienia szerokości. Wybrana opcja ma tło Primary 100 i tekst Primary 700 organizacji (5.3:1). Pozostałe nie mają tła, mają tekst --mds-color-text-muted, a po najechaniu szare tło strony i tekst Neutral 950."
    />
    <ul className="grid grid-cols-1 gap-mds-16 xl:grid-cols-2">
      <ComponentExample
        label="Przełącznik widoku"
        code={
          "<nav className={segmentedControlClassName}>\n  <Link className={getSegmentedControlItemClassName(isActive)} … />\n</nav>"
        }
        description={
          'Np. katalog i zarządzanie kursami (CoursesViewToggle). Wybrana opcja to element z aria-current="page".'
        }
      >
        <SegmentedExample label="Widok kursów" options={VIEW_OPTIONS} defaultValue="catalogue" />
      </ComponentExample>
      <ComponentExample
        label="Z licznikami"
        code="<SegmentedControlCount>{count}</SegmentedControlCount>"
        description="Licznik po etykiecie pokazuje, ile elementów jest w danym widoku."
      >
        <SegmentedExample
          label="Sekcje kursów"
          options={COUNTED_OPTIONS}
          defaultValue="catalogue"
        />
      </ComponentExample>
    </ul>
  </section>
);
