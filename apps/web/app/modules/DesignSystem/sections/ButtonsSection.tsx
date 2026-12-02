import { ArrowRight, Download, Plus } from "lucide-react";

import { Button, type ButtonProps } from "~/components/ui/button";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

type ButtonVariant = NonNullable<ButtonProps["variant"]>;
type ButtonSize = NonNullable<ButtonProps["size"]>;

const VARIANTS: { variant: ButtonVariant; label: string; description: string }[] = [
  {
    variant: "primary",
    label: "Primary",
    description: "Główna akcja ekranu. Kolor organizacji (--brand), tekst w --contrast.",
  },
  {
    variant: "outline",
    label: "Outline",
    description: "Druga akcja obok Primary, np. Anuluj albo Pobierz raport.",
  },
  {
    variant: "secondary",
    label: "Secondary",
    description: "Cicha akcja bez koloru marki (obramowanie --mds-color-border-quiet).",
  },
  {
    variant: "destructive",
    label: "Destructive",
    description: "Usuwanie i akcje, których nie da się cofnąć.",
  },
  {
    variant: "ghost",
    label: "Ghost",
    description: "Kompaktowy: przyciski z ikoną, menu, komórki kalendarza.",
  },
  { variant: "link", label: "Link", description: "Akcja w treści tekstu." },
];

const SIZES: { size: ButtonSize; label: string; description: string }[] = [
  { size: "sm", label: "sm", description: "36 px, gęste widoki i tabele." },
  { size: "default", label: "default", description: "46 px (--mds-button-height-small)." },
  { size: "lg", label: "lg", description: "50 px (--mds-button-height-big), większy tekst." },
];

export const ButtonsSection = () => (
  <div className="flex flex-col gap-y-mds-64">
    <section className="flex flex-col gap-y-mds-24">
      <GroupHeader
        heading="Warianty"
        description="Primary, Outline, Secondary i Destructive mają typografię marki i kształt pigułki. Ghost i Link zostają kompaktowe."
      />
      <ul className="grid grid-cols-1 gap-mds-16 sm:grid-cols-2 xl:grid-cols-3">
        {VARIANTS.map(({ variant, label, description }) => (
          <ComponentExample
            key={variant}
            label={label}
            code={`<Button variant="${variant}">`}
            description={description}
          >
            <Button variant={variant}>{label}</Button>
          </ComponentExample>
        ))}
      </ul>
    </section>

    <section className="flex flex-col gap-y-mds-24">
      <GroupHeader heading="Rozmiary" />
      <ul className="grid grid-cols-1 gap-mds-16 sm:grid-cols-3">
        {SIZES.map(({ size, label, description }) => (
          <ComponentExample
            key={size}
            label={label}
            code={`<Button size="${size}">`}
            description={description}
          >
            <Button size={size}>Zapisz</Button>
          </ComponentExample>
        ))}
      </ul>
    </section>

    <section className="flex flex-col gap-y-mds-24">
      <GroupHeader heading="Ikony i stany" />
      <ul className="grid grid-cols-1 gap-mds-16 sm:grid-cols-2 xl:grid-cols-4">
        <ComponentExample
          label="Z ikoną"
          code={'<Button>\n  <Plus className="size-4" /> Dodaj\n</Button>'}
          description="Ikona lucide-react, 16 px, przed albo po tekście."
          previewClassName="gap-mds-12"
        >
          <Button className="gap-x-mds-8">
            <Plus aria-hidden="true" className="size-4" />
            Dodaj kurs
          </Button>
          <Button variant="outline" className="gap-x-mds-8">
            Dalej
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </ComponentExample>
        <ComponentExample
          label="Tylko ikona"
          code={'<Button variant="ghost" size="icon">'}
          description="Zawsze z nazwą dla czytnika ekranu (aria-label przez t() albo sr-only)."
        >
          <Button variant="ghost" size="icon">
            <Download aria-hidden="true" className="size-5" />
            <span className="sr-only">Pobierz</span>
          </Button>
          <Button variant="outline" size="icon">
            <Plus aria-hidden="true" className="size-5" />
            <span className="sr-only">Dodaj</span>
          </Button>
        </ComponentExample>
        <ComponentExample
          label="Wyłączony"
          code="<Button disabled>"
          description="Krycie 40%, bez reakcji na kursor."
        >
          <Button disabled>Zapisz</Button>
          <Button variant="outline" disabled>
            Anuluj
          </Button>
        </ComponentExample>
        <ComponentExample
          label="Fokus z klawiatury"
          code="focus-visible:outline-mds-focus-outline"
          description="Obrys 2 px w Primary 700 organizacji. Przejdź Tabem po przyciskach, żeby go zobaczyć."
        >
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
        </ComponentExample>
      </ul>
    </section>
  </div>
);
