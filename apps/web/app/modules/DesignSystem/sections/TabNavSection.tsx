import { useState } from "react";

import { TabNav, TabNavItem } from "~/components/ui/tab-nav";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

type TabOption = { value: string; label: string };

type TabNavExampleProps = {
  label: string;
  options: TabOption[];
  defaultValue: string;
};

const TabNavExample = ({ label, options, defaultValue }: TabNavExampleProps) => {
  const [selected, setSelected] = useState(defaultValue);

  return (
    <TabNav role="navigation" aria-label={label} className="w-full">
      {options.map((option) => (
        <TabNavItem
          key={option.value}
          isActive={option.value === selected}
          onClick={() => setSelected(option.value)}
        >
          {option.label}
        </TabNavItem>
      ))}
    </TabNav>
  );
};

const COURSE_TABS: TabOption[] = [
  { value: "toc", label: "Spis treści" },
  { value: "statistics", label: "Statystyki" },
  { value: "chat", label: "Dyskusja" },
];

const COUNTED_TABS: TabOption[] = [
  { value: "program", label: "Program" },
  { value: "about", label: "O kursie" },
  { value: "discussion", label: "Dyskusja (14)" },
  { value: "participants", label: "Uczestnicy (8)" },
  { value: "statistics", label: "Statystyki" },
];

export const TabNavSection = () => (
  <section className="flex flex-col gap-y-mds-24">
    <GroupHeader
      heading="Warianty"
      description="Etykiety All Round Gothic 600 wielkimi literami, 14 px z odstępem 24 px między zakładkami (od 1536 px: 16 px i 32 px, token --mds-text-tab-size), odstęp liter 0.1em, nad linią --mds-color-border. Wybrana zakładka ma kolor --mds-color-text i podkreślenie 2 px w kolorze Primary 700 organizacji; pozostałe mają --mds-color-text-muted i ciemnieją po najechaniu. Grubość tekstu się nie zmienia, więc rząd nie przeskakuje. Na telefonach odstęp między zakładkami to 16 px. Gdy zakładki się nie mieszczą, rząd przewija się w poziomie bez paska przewijania, a ucięta krawędź zanika; kliknięta zakładka przewija się w całości do widoku."
    />
    <ul className="grid grid-cols-1 gap-mds-16">
      <ComponentExample
        label="Zakładki kursu"
        code={"<TabNav>\n  <TabNavItem isActive={isActive} onClick={…}>…</TabNavItem>\n</TabNav>"}
        description='Np. spis treści, statystyki i dyskusja na stronie kursu (CourseOverviewTabs). Wybrana zakładka ma aria-current="page" i data-state="active".'
        previewClassName="justify-start"
      >
        <TabNavExample label="Sekcje kursu" options={COURSE_TABS} defaultValue="toc" />
      </ComponentExample>
      <ComponentExample
        label="Z licznikami"
        code="<TabNavItem isActive={isActive}>{label} ({count})</TabNavItem>"
        description="Liczba w nawiasie po etykiecie mówi, ile elementów jest w zakładce."
        previewClassName="justify-start"
      >
        <TabNavExample
          label="Sekcje kursu z licznikami"
          options={COUNTED_TABS}
          defaultValue="program"
        />
      </ComponentExample>
    </ul>
  </section>
);
