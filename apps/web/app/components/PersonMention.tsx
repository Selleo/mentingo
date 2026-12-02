import type { ReactNode } from "react";

export const personMentionClass = "font-medium text-primary-700 dark:text-primary-300";

export function PersonMention({ children }: { children: ReactNode }) {
  return (
    <span data-person-mention className={personMentionClass}>
      {children}
    </span>
  );
}
