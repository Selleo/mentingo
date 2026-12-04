import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type CourseAboutCardProps = {
  Icon: LucideIcon;
  title: string;
  /** Extra controls on the right of the title, e.g. the outcome counter and add button. */
  actions?: ReactNode;
  children: ReactNode;
  "data-testid"?: string;
};

export function CourseAboutCard({
  Icon,
  title,
  actions,
  children,
  "data-testid": testId,
}: CourseAboutCardProps) {
  return (
    <section
      data-testid={testId}
      className="flex flex-col gap-mds-16 rounded-mds-card border border-mds-border bg-white p-mds-24"
    >
      <div className="flex items-center gap-mds-12">
        <Icon aria-hidden className="size-5 shrink-0 text-neutral-950" />
        <h2 className="body-base-md min-w-0 flex-1 font-semibold text-neutral-950">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}
