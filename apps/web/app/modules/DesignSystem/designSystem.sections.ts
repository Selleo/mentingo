import type { DesignSystemSection } from "./designSystem.types";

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
