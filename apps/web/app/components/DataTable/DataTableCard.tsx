import { cn } from "~/lib/utils";

import type { ReactNode } from "react";

type DataTableCardProps = {
  children: ReactNode;
  className?: string;
};

/** Groups a table's toolbar, selection bar, rows and pagination directly on the page background. */
export function DataTableCard({ children, className }: DataTableCardProps) {
  return <section className={cn("flex min-w-0 flex-col", className)}>{children}</section>;
}
