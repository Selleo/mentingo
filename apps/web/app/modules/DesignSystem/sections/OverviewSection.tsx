import { FOUNDATION_SECTIONS } from "../designSystem.sections";
import { scrollToSection } from "../utils/scrollToSection";

const SOURCE_FILES = [
  {
    path: "app/styles/design-tokens.css",
    usage: "Zmienne CSS (--mtg-*, --mds-*) i font All Round Gothic.",
  },
  { path: "app/styles/design-tokens.ts", usage: "Nazwy klas Tailwind dla tokenów i progi." },
  { path: "app/index.css", usage: "Zmienne motywu, kolory organizacji i style .h1–.details." },
];

export const OverviewSection = () => (
  <div className="flex flex-col gap-y-mds-48">
    <ul className="grid grid-cols-1 gap-mds-16 sm:grid-cols-2 xl:grid-cols-3">
      {FOUNDATION_SECTIONS.filter((section) => section.id !== "przeglad").map((section) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            onClick={(event) => scrollToSection(event, section.id)}
            className="flex h-full flex-col gap-y-mds-8 rounded-mds-inner border border-mds-border bg-mds-bg-surface p-mds-24 transition-colors duration-mds-control ease-mds-out hover:border-primary-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-mds-focus-outline"
          >
            <span className="font-mono text-xs text-mds-text-muted">{section.number}</span>
            <span className="h5 text-mds-text">{section.title}</span>
            <span className="body-sm line-clamp-3 text-mds-text-body">{section.lead}</span>
          </a>
        </li>
      ))}
    </ul>

    <div className="flex flex-col gap-y-mds-12 rounded-mds-inner border border-mds-border bg-mds-bg-surface p-mds-24">
      <span className="body-sm font-semibold text-mds-text">Skąd biorą się wartości</span>
      <ul className="flex flex-col gap-y-mds-8">
        {SOURCE_FILES.map((file) => (
          <li key={file.path} className="body-sm text-mds-text-body">
            <code className="font-mono text-xs text-mds-text">{file.path}</code> — {file.usage}
          </li>
        ))}
      </ul>
      <p className="body-sm text-mds-text-body">
        Strona działa tylko w buildach deweloperskich i testowych; w produkcji trasy /design-system
        nie ma.
      </p>
    </div>
  </div>
);
