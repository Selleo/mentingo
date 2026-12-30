import { Link } from "@remix-run/react";
import { ArrowLeft } from "lucide-react";

import { Button } from "~/components/ui/button";

import type { TopBarBackHeader as TopBarBackHeaderData } from "./TopBar.types";

type TopBarBackHeaderProps = {
  backHeader: TopBarBackHeaderData;
};

// Lesson redesign: the design system back button, then a Gothic 12px/600 uppercase kicker over a
// Gothic 16px/600 title. Built from design system tokens.
export const TopBarBackHeader = ({ backHeader }: TopBarBackHeaderProps) => {
  const { href, backLabel, kicker, title } = backHeader;

  return (
    <div className="flex min-w-0 items-center gap-mds-16">
      <Button asChild variant="back" size="icon" className="shrink-0">
        <Link to={href} aria-label={backLabel}>
          <ArrowLeft aria-hidden="true" className="size-5" />
        </Link>
      </Button>

      <div className="flex min-w-0 flex-col font-mds-display font-semibold">
        <span className="text-mds-button-sm uppercase leading-[1.6] tracking-[0.1em] text-mds-text-muted">
          {kicker}
        </span>
        <span
          title={title}
          className="truncate text-[length:var(--mds-text-body-size)] leading-[1.4] text-mds-text"
        >
          {title}
        </span>
      </div>
    </div>
  );
};
