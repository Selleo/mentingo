import type { DesignSystemNavGroup, DesignSystemSection } from "./designSystem.types";

// Developer-only page: copy is Polish and the page root sets lang="pl".
export const FOUNDATION_SECTIONS: DesignSystemSection[] = [
  {
    id: "przeglad",
    number: "00",
    title: "Przegląd",
    lead: "Podstawy wyglądu aplikacji Mentingo: kolory, typografia, odstępy, zaokrąglenia, cienie i ruch. Wartości są czytane na żywo z tokenów aplikacji, więc ta strona nie rozjedzie się z kodem.",
  },
  {
    id: "logo",
    number: "01",
    title: "Logo",
    lead: "Logo platformy. Organizacja może podmienić je na własne w ustawieniach marki, a wtedy ta sekcja pokaże jej wersję.",
  },
  {
    id: "kolory",
    number: "02",
    title: "Kolory",
    lead: "Paleta aplikacji w pięciu grupach. Kliknij wartość HEX, żeby ją skopiować.",
  },
  {
    id: "typografia",
    number: "03",
    title: "Typografia",
    lead: "Style tekstu aplikacji. Nagłówki używają All Round Gothic, tekst Open Sans. Rozmiary rosną na progach 768, 1280 i 1920 px.",
  },
  {
    id: "siatka",
    number: "04",
    title: "Siatka i odstępy",
    lead: "Odstępy trzymają się siatki 4 px. Nazwa tokenu to jego wartość w pikselach.",
  },
  {
    id: "promienie",
    number: "05",
    title: "Promienie i cienie",
    lead: "Zaokrąglenia z tokenów mds oraz skala cieni Tailwind, której aplikacja używa na kartach, menu i oknach.",
  },
  {
    id: "ruch",
    number: "06",
    title: "Animacja i ruch",
    lead: "Czasy trwania i krzywe przejść. Najedź na wiersz, żeby zobaczyć ruch.",
  },
];

export const COMPONENT_SECTIONS: DesignSystemSection[] = [
  {
    id: "przyciski",
    number: "07",
    title: "Przyciski",
    lead: "Button z app/components/ui. Warianty marki idą za kolorem organizacji, a typografia to All Round Gothic 600 wielkimi literami.",
  },
  {
    id: "pola-tekstowe",
    number: "08",
    title: "Pola tekstowe",
    lead: "Input z etykietą (Label) i komunikatem błędu (FormValidationError). Ten sam wygląd pola mają Textarea i Select.",
  },
  {
    id: "textarea",
    number: "09",
    title: "Textarea",
    lead: "Pole wielowierszowe na dłuższe teksty: opisy, komentarze, odpowiedzi otwarte.",
  },
  {
    id: "checkbox-radio",
    number: "10",
    title: "Checkbox i radio",
    lead: "Checkbox oraz RadioGroup z app/components/ui: wybór wielu opcji albo jednej z listy.",
  },
  {
    id: "wlacznik",
    number: "11",
    title: "Włącznik",
    lead: "Switch z app/components/ui/switch: włączanie i wyłączanie pojedynczego ustawienia, np. certyfikatu kursu.",
  },
  {
    id: "przelacznik",
    number: "12",
    title: "Przełącznik",
    lead: "Segmented control z app/components/ui/segmented-control: wybór jednego z kilku widoków tej samej treści.",
  },
  {
    id: "zakladki",
    number: "13",
    title: "Zakładki",
    lead: "TabNavItem z app/components/ui/tab-nav: przełączanie sekcji jednej strony, np. spisu treści, statystyk i dyskusji kursu.",
  },
  {
    id: "karty",
    number: "14",
    title: "Karty",
    lead: "Card z app/components/ui na treść w panelach, karta kursu z katalogu oraz karta widżetu panelu głównego.",
  },
  {
    id: "odznaki",
    number: "15",
    title: "Odznaki statusu",
    lead: "StatusBadge z app/components/ui/status-badge: krótka etykieta stanu z ikoną, np. przypisany kurs na karcie albo darmowy rozdział.",
  },
  {
    id: "tabela",
    number: "16",
    title: "Tabela",
    lead: "Table z app/components/ui/table: dane w wierszach i kolumnach w białej karcie, np. zapisani studenci albo statystyki kursu.",
  },
];

export const NAV_GROUPS: DesignSystemNavGroup[] = [
  { id: "podstawy", title: "Podstawy", sections: FOUNDATION_SECTIONS },
  { id: "komponenty", title: "Komponenty", sections: COMPONENT_SECTIONS, collapsible: true },
];

export const ALL_SECTIONS = NAV_GROUPS.flatMap((group) => group.sections);
