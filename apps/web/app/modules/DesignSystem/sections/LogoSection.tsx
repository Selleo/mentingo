import { PlatformLogo } from "~/components/PlatformLogo";

const LOGO_VARIANTS = [
  { variant: "full", title: "Pełne logo", usage: "Pasek boczny, logowanie, e-maile." },
  { variant: "signet", title: "Sygnet", usage: "Zwinięty pasek boczny, favicon, małe miejsca." },
] as const;

export const LogoSection = () => (
  <ul className="grid grid-cols-1 gap-mds-16 md:grid-cols-2">
    {LOGO_VARIANTS.map(({ variant, title, usage }) => (
      <li
        key={variant}
        className="flex flex-col overflow-hidden rounded-mds-inner border border-mds-border bg-mds-bg-surface"
      >
        <div className="flex h-48 items-center justify-center border-b border-mds-border bg-mds-bg-page p-mds-32">
          <PlatformLogo variant={variant} className="h-12 w-auto max-w-full" />
        </div>
        <div className="flex flex-col gap-y-mds-4 p-mds-16">
          <span className="body-sm font-semibold text-mds-text">{title}</span>
          <code className="font-mono text-xs text-mds-text-muted">
            {`<PlatformLogo variant="${variant}" />`}
          </code>
          <p className="body-sm text-mds-text-body">{usage}</p>
        </div>
      </li>
    ))}
  </ul>
);
