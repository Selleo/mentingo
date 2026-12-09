import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Download,
  Plus,
  Settings2,
  Trash2,
  type LucideIcon,
} from "lucide-react";

import { Button, type ButtonProps } from "~/components/ui/button";

import { ComponentExample } from "../components/ComponentExample";
import { GroupHeader } from "../components/SectionHeader";

type ButtonVariant = NonNullable<ButtonProps["variant"]>;
type ButtonSize = NonNullable<ButtonProps["size"]>;

const VARIANTS: {
  variant: ButtonVariant;
  label: string;
  description: string;
  previewClassName?: string;
}[] = [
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
    variant: "outline-inverse",
    label: "Outline inverse",
    description:
      "Biały outline na ciemnym tle lub zdjęciu, np. Więcej informacji w nagłówku kursu. Tło --mds-color-bg-inverse (czarny 40%) z backdrop-blur-mds-pill, po najechaniu nakładka bg-mds-inverse-hover (biały 10% na ciemnym tle).",
    previewClassName: "bg-mds-text",
  },
  {
    variant: "secondary",
    label: "Secondary",
    description: "Cicha akcja bez koloru marki (obramowanie --mds-color-border-quiet).",
  },
  {
    variant: "destructive",
    label: "Destructive",
    description: "Usuwanie i akcje, których nie da się cofnąć. Tło --destructive (error-600).",
  },
  {
    variant: "destructive-outline",
    label: "Destructive outline",
    description:
      "Spokojniejsza akcja niszcząca obok treści, np. Archiwizuj w ustawieniach kursu. Obramowanie error-300, tekst error-700, tło error-50 po najechaniu.",
  },
  {
    variant: "ghost",
    label: "Ghost",
    description:
      "Akcja bez tła; szare tło (--mds-color-bg-subtle) dopiero po najechaniu. Rogi 12 px, typografia marki. Wersje icon i xs zostają kompaktowe.",
  },
  { variant: "link", label: "Link", description: "Akcja w treści tekstu." },
];

const SIZES: { size: ButtonSize; label: string; description: string }[] = [
  {
    size: "sm",
    label: "sm",
    description: "36 px (--mds-button-height-compact), boki 20 px, gęste widoki i tabele.",
  },
  {
    size: "default",
    label: "default",
    description: "40 px (--mds-button-height-small), boki 20 px.",
  },
  {
    size: "lg",
    label: "lg",
    description: "46 px (--mds-button-height-big), boki 32 px, tekst 14 px.",
  },
];

const ICON_VARIANTS: {
  variant: ButtonVariant;
  label: string;
  icon: LucideIcon;
  iconName: string;
}[] = [
  { variant: "primary", label: "Dostosuj panel", icon: Settings2, iconName: "Settings2" },
  { variant: "outline", label: "Pobierz raport", icon: Download, iconName: "Download" },
  { variant: "secondary", label: "Dodaj notatkę", icon: Plus, iconName: "Plus" },
  { variant: "destructive", label: "Usuń", icon: Trash2, iconName: "Trash2" },
  { variant: "destructive-outline", label: "Archiwizuj", icon: Archive, iconName: "Archive" },
  { variant: "ghost", label: "Dostosuj panel", icon: Settings2, iconName: "Settings2" },
];

export const ButtonsSection = () => (
  <div className="flex flex-col gap-y-mds-64">
    <section className="flex flex-col gap-y-mds-24">
      <GroupHeader
        heading="Warianty"
        description="Primary, Outline, Outline inverse, Secondary, Destructive, Destructive outline i Ghost mają typografię marki i rogi 12 px (rounded-mds-button), tekst 12 px / 600 (lg: 14 px). Link zostaje kompaktowy."
      />
      <ul className="grid grid-cols-1 gap-mds-16 sm:grid-cols-2 xl:grid-cols-3">
        {VARIANTS.map(({ variant, label, description, previewClassName }) => (
          <ComponentExample
            key={variant}
            label={label}
            code={`<Button variant="${variant}">`}
            description={description}
            previewClassName={previewClassName}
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
      <GroupHeader
        heading="Z ikoną"
        description="Ikona lucide-react 16 px (size-4) z aria-hidden, 8 px od tekstu (gap-x-mds-8). Ikona przed tekstem opisuje akcję, strzałka po tekście prowadzi dalej."
      />
      <ul className="grid grid-cols-1 gap-mds-16 sm:grid-cols-2 xl:grid-cols-4">
        {ICON_VARIANTS.map(({ variant, label, icon: Icon, iconName }) => (
          <ComponentExample
            key={variant}
            label={`${variant} z ikoną`}
            code={`<Button variant="${variant}" className="gap-x-mds-8">\n  <${iconName} aria-hidden="true" className="size-4" />\n  ${label}\n</Button>`}
          >
            <Button variant={variant} className="gap-x-mds-8">
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </Button>
          </ComponentExample>
        ))}
      </ul>
      <ul className="grid grid-cols-1 gap-mds-16 sm:grid-cols-2 xl:grid-cols-4">
        {SIZES.map(({ size, label }) => (
          <ComponentExample
            key={size}
            label={`${label} z ikoną`}
            code={`<Button size="${size}" className="gap-x-mds-8">`}
          >
            <Button size={size} className="gap-x-mds-8">
              <Plus aria-hidden="true" className="size-4" />
              Dodaj kurs
            </Button>
          </ComponentExample>
        ))}
        <ComponentExample
          label="Ikona po tekście"
          code={
            '<Button variant="outline" className="gap-x-mds-8">\n  Dalej\n  <ArrowRight aria-hidden="true" className="size-4" />\n</Button>'
          }
          description="Strzałka na końcu dla przejścia dalej."
        >
          <Button variant="outline" className="gap-x-mds-8">
            Dalej
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </ComponentExample>
      </ul>
    </section>

    <section className="flex flex-col gap-y-mds-24">
      <GroupHeader heading="Tylko ikona i stany" />
      <ul className="grid grid-cols-1 gap-mds-16 sm:grid-cols-2 xl:grid-cols-3">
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
          label="Powrót"
          code={
            '<Button asChild variant="back" size="icon">\n  <Link to={href} aria-label={t("…")}>\n    <ArrowLeft aria-hidden="true" className="size-5" />\n  </Link>\n</Button>'
          }
          description="Kwadrat 40 px z obramowaniem --mds-color-border, strzałka w --mds-color-text-secondary. Po najechaniu strzałka i obramowanie w Primary 700 organizacji. Np. powrót z lekcji do spisu treści kursu w górnym pasku."
        >
          <Button variant="back" size="icon">
            <ArrowLeft aria-hidden="true" className="size-5" />
            <span className="sr-only">Wróć</span>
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
