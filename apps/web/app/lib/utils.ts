import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

import { designTokensTheme } from "~/styles/design-tokens";

const themeKeys = (group: unknown) =>
  group && typeof group === "object" ? Object.keys(group) : [];

// Teach tailwind-merge the design token utilities (rounded-mds-card, p-mds-24, text-mds-h2,
// shadow-mds-focus-ring), read from app/styles/design-tokens.ts so the names stay in sync.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      borderRadius: themeKeys(designTokensTheme.borderRadius),
      spacing: themeKeys(designTokensTheme.spacing),
    },
    classGroups: {
      "font-size": [{ text: themeKeys(designTokensTheme.fontSize) }],
      shadow: [{ shadow: themeKeys(designTokensTheme.boxShadow) }],
      "bg-image": [{ bg: themeKeys(designTokensTheme.backgroundImage) }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatWithPlural(count: number, singular: string, plural: string) {
  if (count === 0) return null;

  const pluralizedLabel = count === 1 ? singular : plural;
  return `${count} ${pluralizedLabel}`;
}
