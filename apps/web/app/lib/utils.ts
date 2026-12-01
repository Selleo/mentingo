import mentingoDesignSystemPreset from "@selleo/mentingo-design-system/tailwind-v3";
import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const designSystemTheme = mentingoDesignSystemPreset.theme?.extend ?? {};

const themeKeys = (group: unknown) =>
  group && typeof group === "object" ? Object.keys(group) : [];

// Teach tailwind-merge the design system utilities (rounded-mds-card, p-mds-24, text-mds-h2,
// shadow-mds-drop), read from its Tailwind preset so the names stay in sync with the package.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      borderRadius: themeKeys(designSystemTheme.borderRadius),
      spacing: themeKeys(designSystemTheme.spacing),
    },
    classGroups: {
      "font-size": [{ text: themeKeys(designSystemTheme.fontSize) }],
      shadow: [{ shadow: themeKeys(designSystemTheme.boxShadow) }],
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
