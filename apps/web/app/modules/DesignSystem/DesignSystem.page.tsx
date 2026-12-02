import { useEffect, useState } from "react";

import { PlatformLogo } from "~/components/PlatformLogo";
import { cn } from "~/lib/utils";

import { SectionHeader } from "./components/SectionHeader";
import { FOUNDATION_SECTIONS } from "./designSystem.sections";
import { ColorsSection } from "./sections/ColorsSection";
import { LogoSection } from "./sections/LogoSection";
import { MotionSection } from "./sections/MotionSection";
import { OverviewSection } from "./sections/OverviewSection";
import { RadiusShadowSection } from "./sections/RadiusShadowSection";
import { SpacingSection } from "./sections/SpacingSection";
import { TypographySection } from "./sections/TypographySection";
import { scrollToSection } from "./utils/scrollToSection";

import type { MetaFunction } from "@remix-run/react";
import type { ComponentType } from "react";

export const meta: MetaFunction = () => [{ title: "Design system – Mentingo" }];

const SECTION_CONTENT: Record<string, ComponentType> = {
  przeglad: OverviewSection,
  logo: LogoSection,
  kolory: ColorsSection,
  typografia: TypographySection,
  siatka: SpacingSection,
  promienie: RadiusShadowSection,
  ruch: MotionSection,
};

const FIRST_SECTION_ID = FOUNDATION_SECTIONS[0].id;

// Marks the section nearest the top of the viewport as active, for the sidebar and breadcrumbs.
const useActiveSection = () => {
  const [activeId, setActiveId] = useState(FIRST_SECTION_ID);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((first, second) => first.boundingClientRect.top - second.boundingClientRect.top);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );

    FOUNDATION_SECTIONS.forEach((section) => {
      const element = document.getElementById(section.id);
      if (element) observer.observe(element);
    });

    // The page renders after the browser has tried to jump to the URL hash, so jump again.
    const hashTarget =
      window.location.hash && document.getElementById(window.location.hash.slice(1));
    if (hashTarget) hashTarget.scrollIntoView();

    return () => observer.disconnect();
  }, []);

  return activeId;
};

type SectionNavProps = {
  activeId: string;
  className?: string;
  itemClassName?: string;
};

const SectionNav = ({ activeId, className, itemClassName }: SectionNavProps) => (
  <ul className={className}>
    {FOUNDATION_SECTIONS.map((section) => {
      const isActive = section.id === activeId;
      return (
        <li key={section.id} className="shrink-0">
          <a
            href={`#${section.id}`}
            onClick={(event) => scrollToSection(event, section.id)}
            aria-current={isActive ? "location" : undefined}
            className={cn(
              "flex items-center gap-x-mds-12 rounded-mds-pill px-mds-12 py-mds-8 body-sm font-medium text-mds-text transition-colors duration-mds-control ease-mds-out hover:bg-mds-bg-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-mds-focus-outline",
              isActive && "bg-primary-100 font-semibold text-primary-800 hover:bg-primary-100",
              itemClassName,
            )}
          >
            <span
              className={cn(
                "font-mono text-xs font-bold text-mds-text-muted",
                isActive && "text-primary-800",
              )}
            >
              {section.number}
            </span>
            {section.title}
          </a>
        </li>
      );
    })}
  </ul>
);

export default function DesignSystemPage() {
  const activeId = useActiveSection();
  const activeSection =
    FOUNDATION_SECTIONS.find((section) => section.id === activeId) ?? FOUNDATION_SECTIONS[0];

  return (
    <div lang="pl" className="min-h-screen bg-mds-bg-page font-mds-text text-mds-text">
      <aside className="fixed inset-y-0 left-0 hidden w-72 flex-col gap-y-mds-24 overflow-y-auto border-r border-mds-border bg-mds-bg-surface px-mds-16 py-mds-24 lg:flex">
        <div className="flex items-center justify-between gap-x-mds-12 border-b border-mds-border px-mds-8 pb-mds-24">
          <div className="flex min-w-0 items-center gap-x-mds-8">
            <PlatformLogo className="h-8 w-auto" />
            <span className="shrink-0 rounded-mds-pill bg-mds-tag-bg px-mds-8 py-0.5 font-mds-display text-[10px] font-bold uppercase leading-normal tracking-[0.1em] text-mds-tag-text">
              App
            </span>
          </div>
          <span className="shrink-0 text-right font-mds-display text-mds-button-sm uppercase leading-tight tracking-[0.1em] text-mds-text-muted">
            Design
            <br />
            system
          </span>
        </div>
        <nav aria-labelledby="design-system-nav-heading" className="flex flex-col gap-y-mds-8">
          <h2
            id="design-system-nav-heading"
            className="px-mds-8 font-mds-display text-mds-button-sm font-bold uppercase tracking-[0.2em] text-mds-text"
          >
            Podstawy
          </h2>
          <SectionNav activeId={activeId} className="flex flex-col gap-y-mds-4" />
        </nav>
      </aside>

      <div className="lg:pl-72">
        <header className="sticky top-0 z-10 border-b border-mds-border bg-mds-bg-page/90 backdrop-blur-mds-pill">
          <div className="flex items-center justify-between gap-x-mds-16 px-mds-16 py-mds-12 md:px-mds-32">
            <p className="body-sm min-w-0 truncate text-mds-text-muted">
              Mentingo App <span aria-hidden="true">·</span>{" "}
              <span className="font-semibold text-mds-text">{activeSection.title}</span>
            </p>
          </div>
          <nav
            aria-labelledby="design-system-nav-heading"
            className="overflow-x-auto px-mds-16 pb-mds-12 lg:hidden"
          >
            <SectionNav
              activeId={activeId}
              className="flex w-max gap-x-mds-4"
              itemClassName="whitespace-nowrap"
            />
          </nav>
        </header>

        <main className="mx-auto flex max-w-7xl flex-col gap-y-mds-96 px-mds-16 py-mds-48 md:px-mds-48">
          <h1 className="sr-only">Design system Mentingo</h1>
          {FOUNDATION_SECTIONS.map((section) => {
            const Content = SECTION_CONTENT[section.id];
            return (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-title`}
                className="flex scroll-mt-32 flex-col gap-y-mds-48"
              >
                <SectionHeader section={section} />
                {Content && <Content />}
              </section>
            );
          })}
        </main>
      </div>
    </div>
  );
}
