import type { ColorGroup, ColorToken } from "./designSystem.types";

const scale = (prefix: string, label: string, steps: number[]): ColorToken[] =>
  steps.map((step) => ({
    variable: `--${prefix}-${step}`,
    name: `${label} ${step}`,
    usage: `${prefix}-${step}`,
  }));

const APP_SCALE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

export const COLOR_GROUPS: ColorGroup[] = [
  {
    id: "primary",
    title: "Primary organizacji",
    description:
      "Kolor marki organizacji, ustawiany przez ThemeProvider z jej ustawień. Nosi akcje: przyciski, linki i aktywne stany. Nie zastępuj go stałymi kolorami Mentingo.",
    tokens: scale("primary", "Primary", APP_SCALE_STEPS),
  },
  {
    id: "brand",
    title: "Paleta Mentingo",
    description:
      "Stałe kolory marki Mentingo (--mtg-*). Aplikacja używa ich przez tokeny semantyczne, a nie bezpośrednio.",
    tokens: [
      {
        variable: "--mtg-primary-200",
        name: "Primary 200",
        usage: "--mtg-primary-200",
        description: "Delikatne tła, hover przycisku Outline.",
      },
      {
        variable: "--mtg-primary-300",
        name: "Primary 300",
        usage: "--mtg-primary-300",
        description: "Pigułki, tagi, ring fokusu.",
      },
      {
        variable: "--mtg-primary-400",
        name: "Primary 400",
        usage: "--mtg-primary-400",
        description: "Akcenty na ciemnym tle.",
      },
      {
        variable: "--mtg-primary-500",
        name: "Primary 500",
        usage: "--mtg-primary-500",
        description:
          "Kolor marki. Biały tekst na nim ma tylko 3:1, więc nie do przycisków z tekstem.",
      },
      {
        variable: "--mtg-primary-600",
        name: "Primary 600",
        usage: "--mtg-primary-600",
        description: "Hover przycisku Primary.",
      },
      { variable: "--mtg-primary-700", name: "Primary 700", usage: "--mtg-primary-700" },
      {
        variable: "--mtg-primary-800",
        name: "Primary 800",
        usage: "--mtg-primary-800",
        description: "Stan wciśnięty, tekst w błękicie.",
      },
      {
        variable: "--mtg-accent",
        name: "Accent",
        usage: "--mtg-accent",
        description: "Akcent dekoracyjny. Nie do tekstu (kontrast 2.3:1).",
      },
      {
        variable: "--mtg-error",
        name: "Error",
        usage: "--mtg-error",
        description:
          "Błędy pól i komunikaty o błędzie. Przyciski niszczące używają czerwonej skali error (error-600).",
      },
      { variable: "--mtg-additional-1", name: "Additional 1", usage: "--mtg-additional-1" },
      { variable: "--mtg-additional-2", name: "Additional 2", usage: "--mtg-additional-2" },
      { variable: "--mtg-additional-3", name: "Additional 3", usage: "--mtg-additional-3" },
    ],
  },
  {
    id: "neutral",
    title: "Neutralne",
    description:
      "Szarości aplikacji (neutral-*), wskazujące na najbliższe szarości palety Mentingo. Tekst to Black, nie czysta czerń.",
    tokens: [
      {
        variable: "--color-black",
        name: "Black",
        usage: "black",
        description: "Nagłówki i główny tekst.",
      },
      {
        variable: "--color-white",
        name: "White",
        usage: "white",
        description: "Karty, panele, nawigacja.",
      },
      ...scale("neutral", "Neutral", APP_SCALE_STEPS),
    ],
  },
  {
    id: "status",
    title: "Stany",
    description: "Kolory sukcesu, ostrzeżenia i błędu w komunikatach, odznakach i wykresach.",
    tokens: [
      ...scale("success", "Success", [100, 500, 700]),
      ...scale("warning", "Warning", [100, 500, 700]),
      ...scale("error", "Error", [100, 300, 600, 700]),
    ],
  },
  {
    id: "semantic",
    title: "Tekst, tła i obramowania",
    description:
      "Tokeny semantyczne (--mds-color-*). W nowym UI sięgaj po nie zamiast po surowe kolory, np. text-mds-text albo border-mds-border.",
    tokens: [
      {
        variable: "--mds-color-text",
        name: "Text",
        usage: "text-mds-text",
        description: "Nagłówki, główny tekst.",
      },
      {
        variable: "--mds-color-text-body",
        name: "Text body",
        usage: "text-mds-text-body",
        description: "Akapity.",
      },
      {
        variable: "--mds-color-text-muted",
        name: "Text muted",
        usage: "text-mds-text-muted",
        description: "Opisy, nawigacja, ikony.",
      },
      {
        variable: "--mds-color-text-placeholder",
        name: "Text placeholder",
        usage: "text-mds-text-placeholder",
      },
      {
        variable: "--mds-color-bg-page",
        name: "Bg page",
        usage: "bg-mds-bg-page",
        description: "Tło strony.",
      },
      {
        variable: "--mds-color-bg-surface",
        name: "Bg surface",
        usage: "bg-mds-bg-surface",
        description: "Karty, sekcje, nawigacja.",
      },
      {
        variable: "--mds-color-bg-field",
        name: "Bg field",
        usage: "bg-mds-bg-field",
        description: "Pola formularzy.",
      },
      {
        variable: "--mds-color-bg-subtle",
        name: "Bg subtle",
        usage: "bg-mds-bg-subtle",
        description: "Hover ikon i przycisku Ghost.",
      },
      {
        variable: "--mds-color-border",
        name: "Border",
        usage: "border-mds-border",
        description: "Separatory i karty (dekoracja, bez wymogu kontrastu).",
      },
      {
        variable: "--mds-color-border-strong",
        name: "Border strong",
        usage: "border-mds-border-strong",
        description: "Obrys pól i checkboxa (min. 3:1, WCAG 1.4.11).",
      },
      {
        variable: "--mds-color-focus-ring",
        name: "Focus ring",
        usage: "border-mds-focus-ring",
        description:
          "Fokus pól i checkboxów (min. 3:1). W aplikacji idzie za Primary 700 organizacji.",
      },
      {
        variable: "--mds-color-focus-outline",
        name: "Focus outline",
        usage: "outline-mds-focus-outline",
        description: "Fokus przycisków. W aplikacji idzie za Primary 700 organizacji.",
      },
    ],
  },
];

export const COLOR_VARIABLES = COLOR_GROUPS.flatMap((group) =>
  group.tokens.map((token) => token.variable),
);
