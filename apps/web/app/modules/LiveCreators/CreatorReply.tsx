import { Sparkles } from "lucide-react";

import type { ReactNode } from "react";

/** Marks what AI says and does, and keeps both in one column. */
export function CreatorReply({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-mds-8">
      <span
        aria-hidden
        className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-100 text-primary-700"
      >
        <Sparkles className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1 space-y-mds-8">{children}</div>
    </div>
  );
}
