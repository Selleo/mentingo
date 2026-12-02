import type { DesignSystemSection } from "../designSystem.types";

type SectionHeaderProps = {
  section: DesignSystemSection;
};

export const SectionHeader = ({ section }: SectionHeaderProps) => (
  <header className="flex flex-col gap-y-mds-16">
    <span
      aria-hidden="true"
      className="inline-flex w-fit items-center gap-x-mds-8 rounded-mds-pill bg-primary-300 px-mds-24 py-mds-4 font-mds-display text-mds-button-sm font-bold uppercase tracking-[0.1em] text-mds-tag-text"
    >
      <span className="font-mono font-semibold text-mds-text-muted">{section.number}</span>
      <span className="text-mds-text-muted">•</span>
      <span>{section.title}</span>
    </span>
    <h2 id={`${section.id}-title`} className="h1 text-mds-text">
      {section.title}
    </h2>
    <p className="body-lg max-w-3xl text-mds-text-body">{section.lead}</p>
  </header>
);

type GroupHeaderProps = {
  id?: string;
  heading: string;
  description?: string;
};

export const GroupHeader = ({ id, heading, description }: GroupHeaderProps) => (
  <div className="flex flex-col gap-y-mds-16">
    <h3
      id={id}
      className="border-b border-mds-border pb-mds-16 font-mds-display text-mds-label uppercase text-mds-text"
    >
      {heading}
    </h3>
    {description && <p className="body-sm max-w-3xl text-mds-text-body">{description}</p>}
  </div>
);
