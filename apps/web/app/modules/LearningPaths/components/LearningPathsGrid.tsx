import type { ReactNode } from "react";

/** Path cards in up to three columns; cards of one row share their height. */
export function LearningPathsGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-mds-16 md:grid-cols-2 xl:grid-cols-3">{children}</div>
  );
}
