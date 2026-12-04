import { cn } from "~/lib/utils";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type CourseDetailsRowProps = {
  Icon: LucideIcon;
  label: string;
  value: ReactNode;
  /** Opens the row's details, e.g. deadline settings. Without it the row is plain text. */
  onClick?: () => void;
  /** Fades a setting an admin has turned off. */
  isMuted?: boolean;
};

// One line of the course "Details" card: icon and label on the left, the value in bold on the right.
export const CourseDetailsRow = ({
  Icon,
  label,
  value,
  onClick,
  isMuted = false,
}: CourseDetailsRowProps) => {
  const content = (
    <>
      <Icon aria-hidden className="size-mds-icon-md shrink-0 text-primary-700" />
      <span className="flex-1 text-sm text-mds-text-muted">{label}</span>
      <span className="text-right text-sm font-bold text-mds-text transition-colors duration-mds-control group-hover/details-row:text-primary-700">
        {value}
      </span>
    </>
  );
  const rowClassName = cn("flex w-full items-center gap-x-mds-12 py-mds-12 text-left", {
    "opacity-50": isMuted,
  });

  if (!onClick) return <div className={rowClassName}>{content}</div>;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        rowClassName,
        "group/details-row focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]",
      )}
    >
      {content}
    </button>
  );
};
