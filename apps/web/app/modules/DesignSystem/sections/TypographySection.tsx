import { useEffect, useRef, useState } from "react";

import { cn } from "~/lib/utils";

import { GroupHeader } from "../components/SectionHeader";
import { useCssVariables } from "../hooks/useCssVariables";

type TextStyle = {
  className: string;
  token: string;
  sample: string;
};

const HEADING_STYLES: TextStyle[] = [
  { className: "h1", token: "H2 (--mds-text-h2-*)", sample: "Twój panel główny" },
  { className: "h3", token: "H4 (--mds-text-h4-*)", sample: "Kursy obowiązkowe" },
  { className: "h5", token: "H5 (--mds-text-h5-*)", sample: "Postęp kursów" },
];

const BODY_STYLES: TextStyle[] = [
  {
    className: "body-lg",
    token: "Body Large (--mds-text-body-lg-*)",
    sample: "Lead strony i ważne opisy.",
  },
  {
    className: "body-base",
    token: "Body (--mds-text-body-*)",
    sample: "Podstawowy tekst akapitów w aplikacji.",
  },
  {
    className: "body-sm",
    token: "Body Small (--mds-text-body-sm-*)",
    sample: "Opisy pól, metadane i treść kart.",
  },
  { className: "details", token: "12 px, linia Body Small", sample: "Szczegóły, podpisy, daty." },
  {
    className: "body-base-md",
    token: "Body + waga 500 (warianty -md)",
    sample: "Wyróżniony tekst w treści.",
  },
];

const FONT_VARIABLES = ["--mds-font-display", "--mds-font-text"] as const;

const TextSample = ({ style }: { style: TextStyle }) => {
  const sampleRef = useRef<HTMLParagraphElement>(null);
  const [metrics, setMetrics] = useState("");

  useEffect(() => {
    const measure = () => {
      if (!sampleRef.current) return;
      const computed = getComputedStyle(sampleRef.current);
      setMetrics(`${computed.fontSize} / ${computed.lineHeight} · ${computed.fontWeight}`);
    };

    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  return (
    <li className="grid grid-cols-1 gap-mds-16 border-b border-mds-border py-mds-24 last:border-b-0 md:grid-cols-[minmax(0,1fr)_16rem]">
      <p ref={sampleRef} className={cn(style.className, "min-w-0 break-words text-mds-text")}>
        {style.sample}
      </p>
      <div className="flex flex-col gap-y-mds-4 font-mono text-xs text-mds-text-muted">
        <code className="text-mds-text">.{style.className}</code>
        <span>{style.token}</span>
        <span>{metrics}</span>
      </div>
    </li>
  );
};

export const TypographySection = () => {
  const fonts = useCssVariables(FONT_VARIABLES);

  return (
    <div className="flex flex-col gap-y-mds-64">
      <section className="flex flex-col gap-y-mds-24">
        <GroupHeader heading="Kroje" />
        <div className="grid grid-cols-1 gap-mds-16 md:grid-cols-2">
          <div className="flex flex-col gap-y-mds-12 rounded-mds-inner border border-mds-border bg-mds-bg-surface p-mds-24">
            <span className="font-mds-display text-5xl font-semibold text-mds-text">Aa</span>
            <span className="body-sm font-semibold text-mds-text">All Round Gothic</span>
            <code className="break-words font-mono text-xs text-mds-text-muted">
              font-mds-display · {fonts["--mds-font-display"]}
            </code>
            <p className="body-sm text-mds-text-body">
              Nagłówki, przyciski i etykiety. Waga 600, z kitu Adobe Fonts (Typekit).
            </p>
          </div>
          <div className="flex flex-col gap-y-mds-12 rounded-mds-inner border border-mds-border bg-mds-bg-surface p-mds-24">
            <span className="font-mds-text text-5xl font-semibold text-mds-text">Aa</span>
            <span className="body-sm font-semibold text-mds-text">Open Sans</span>
            <code className="break-words font-mono text-xs text-mds-text-muted">
              font-sans · {fonts["--mds-font-text"]}
            </code>
            <p className="body-sm text-mds-text-body">Cały tekst treści, pola i tabele.</p>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-y-mds-8">
        <GroupHeader
          heading="Nagłówki"
          description=".h1 i .h2 dają H2 marki, .h3 i .h4 dają H4, .h5 i .h6 dają H5. H1 marki to rozmiar z hero strony www, więc aplikacja go nie używa."
        />
        <ul>
          {HEADING_STYLES.map((style) => (
            <TextSample key={style.className} style={style} />
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-y-mds-8">
        <GroupHeader heading="Tekst" />
        <ul>
          {BODY_STYLES.map((style) => (
            <TextSample key={style.className} style={style} />
          ))}
        </ul>
      </section>
    </div>
  );
};
