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
  /** Small link under the label, e.g. "Show certificate". The row itself is then not clickable. */
  action?: { label: string; onClick: () => void };
};

/** Small primary text link under a setting or detail label, e.g. "Configure" or "Show certificate". */
export const detailsActionLinkClassName =
  "self-start text-xs font-semibold text-primary-700 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]";

// One line of the course "Details" card: icon and label on the left, the value in bold on the right.
export const CourseDetailsRow = ({
  Icon,
  label,
  value,
  onClick,
  isMuted = false,
  action,
}: CourseDetailsRowProps) => {
  const content = (
    <>
      <Icon aria-hidden className="size-mds-icon-md shrink-0 text-primary-700" />
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="text-sm text-mds-text-muted">{label}</span>
        {action && (
          <button type="button" onClick={action.onClick} className={detailsActionLinkClassName}>
            {action.label}
          </button>
        )}
      </span>
      <span className="text-right text-sm font-bold text-mds-text transition-colors duration-mds-control group-hover/details-row:text-primary-700">
        {value}
      </span>
    </>
  );
  // Top-aligned so the icon and label stay on the first line of a two-line value (certificate
  // issue and expiry dates). Fade the contents, not the row: its top border is the divider line.
  const rowClassName = cn("flex w-full items-start gap-x-mds-12 py-mds-12 text-left", {
    "[&>*]:opacity-50": isMuted,
  });

  if (!onClick || action) return <div className={rowClassName}>{content}</div>;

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
