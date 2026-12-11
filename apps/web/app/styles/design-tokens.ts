import type { Config } from "tailwindcss";

// Tailwind names for the Mentingo design tokens (app/styles/design-tokens.css).
// Utilities use the mds- prefix: text-mds-text, bg-mds-bg-surface, p-mds-24, rounded-mds-card, text-mds-h2.
// Values are var(--mds-*), so opacity modifiers (bg-mds-text/50) are not supported.
// Shared by tailwind.config.ts, the tailwind-merge setup in app/lib/utils.ts and the /design-system page.

// Tailwind breakpoints (min-width).
export const breakpoints = {
  xs: "375px",
  sm: "640px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
  "2xl": "1440px",
  "3xl": "1680px",
};

export const designTokensTheme = {
  colors: {
    mds: {
      text: "var(--mds-color-text)",
      "text-secondary": "var(--mds-color-text-secondary)",
      "text-body": "var(--mds-color-text-body)",
      "text-muted": "var(--mds-color-text-muted)",
      "text-subtle": "var(--mds-color-text-subtle)",
      "text-placeholder": "var(--mds-color-text-placeholder)",
      "text-inverse": "var(--mds-color-text-inverse)",
      "text-inverse-hover": "var(--mds-color-text-inverse-hover)",
      "text-accent": "var(--mds-color-text-accent)",
      "text-strong-accent": "var(--mds-color-text-strong-accent)",
      "text-error": "var(--mds-color-text-error)",
      "bg-page": "var(--mds-color-bg-page)",
      "bg-surface": "var(--mds-color-bg-surface)",
      "bg-field": "var(--mds-color-bg-field)",
      "bg-subtle": "var(--mds-color-bg-subtle)",
      "bg-brand": "var(--mds-color-bg-brand)",
      "bg-inverse": "var(--mds-color-bg-inverse)",
      "bg-inverse-hover": "var(--mds-color-bg-inverse-hover)",
      border: "var(--mds-color-border)",
      "border-strong": "var(--mds-color-border-strong)",
      "border-quiet": "var(--mds-color-border-quiet)",
      "border-error": "var(--mds-color-border-error)",
      action: "var(--mds-color-action)",
      "action-hover": "var(--mds-color-action-hover)",
      "action-pressed": "var(--mds-color-action-pressed)",
      "action-soft": "var(--mds-color-action-soft)",
      "on-action": "var(--mds-color-on-action)",
      "tag-bg": "var(--mds-color-tag-bg)",
      "tag-text": "var(--mds-color-tag-text)",
      "tag-white-text": "var(--mds-color-tag-white-text)",
      "focus-ring": "var(--mds-color-focus-ring)",
      "focus-outline": "var(--mds-color-focus-outline)",
      accent: "var(--mds-color-accent)",
      error: "var(--mds-color-error)",
    },
  },
  fontFamily: {
    sans: ["var(--mds-font-text)"],
    "mds-display": ["var(--mds-font-display)"],
    "mds-text": ["var(--mds-font-text)"],
  },
  fontSize: {
    "mds-button": "var(--mds-text-button-size)",
    "mds-button-lg": "var(--mds-text-button-lg-size)",
    "mds-button-sm": "var(--mds-text-button-sm-size)",
    "mds-tab": "var(--mds-text-tab-size)",
    "mds-h1": [
      "var(--mds-text-h1-size)",
      {
        lineHeight: "var(--mds-text-h1-line)",
        letterSpacing: "var(--mds-text-h1-tracking)",
        fontWeight: "var(--mds-text-h1-weight)",
      },
    ],
    "mds-h2": [
      "var(--mds-text-h2-size)",
      {
        lineHeight: "var(--mds-text-h2-line)",
        letterSpacing: "var(--mds-text-h2-tracking)",
        fontWeight: "var(--mds-text-h2-weight)",
      },
    ],
    "mds-h3": [
      "var(--mds-text-h3-size)",
      {
        lineHeight: "var(--mds-text-h3-line)",
        letterSpacing: "var(--mds-text-h3-tracking)",
        fontWeight: "var(--mds-text-h3-weight)",
      },
    ],
    "mds-h4": [
      "var(--mds-text-h4-size)",
      {
        lineHeight: "var(--mds-text-h4-line)",
        letterSpacing: "var(--mds-text-h4-tracking)",
        fontWeight: "var(--mds-text-h4-weight)",
      },
    ],
    "mds-h5": [
      "var(--mds-text-h5-size)",
      {
        lineHeight: "var(--mds-text-h5-line)",
        letterSpacing: "var(--mds-text-h5-tracking)",
        fontWeight: "var(--mds-text-h5-weight)",
      },
    ],
    "mds-body-lg": [
      "var(--mds-text-body-lg-size)",
      {
        lineHeight: "var(--mds-text-body-lg-line)",
        letterSpacing: "var(--mds-text-body-lg-tracking)",
      },
    ],
    "mds-body": [
      "var(--mds-text-body-size)",
      {
        lineHeight: "var(--mds-text-body-line)",
        letterSpacing: "var(--mds-text-body-tracking)",
      },
    ],
    "mds-body-sm": [
      "var(--mds-text-body-sm-size)",
      {
        lineHeight: "var(--mds-text-body-sm-line)",
        letterSpacing: "var(--mds-text-body-sm-tracking)",
      },
    ],
    "mds-label": [
      "var(--mds-text-label-size)",
      {
        lineHeight: "var(--mds-text-label-line)",
        letterSpacing: "var(--mds-text-label-tracking)",
        fontWeight: "var(--mds-text-label-weight)",
      },
    ],
  },
  borderRadius: {
    "mds-0": "var(--mds-radius-0)",
    "mds-control": "var(--mds-radius-control)",
    "mds-highlight": "var(--mds-radius-highlight)",
    "mds-field": "var(--mds-radius-field)",
    "mds-field-sm": "var(--mds-radius-field-sm)",
    "mds-inner": "var(--mds-radius-inner)",
    "mds-card": "var(--mds-radius-card)",
    "mds-button": "var(--mds-radius-button)",
    "mds-section": "var(--mds-radius-section)",
    "mds-pill": "var(--mds-radius-pill)",
  },
  boxShadow: {
    "mds-focus-ring": "var(--mds-shadow-focus-ring)",
  },
  spacing: {
    "mds-4": "var(--mds-space-4)",
    "mds-8": "var(--mds-space-8)",
    "mds-12": "var(--mds-space-12)",
    "mds-16": "var(--mds-space-16)",
    "mds-24": "var(--mds-space-24)",
    "mds-32": "var(--mds-space-32)",
    "mds-40": "var(--mds-space-40)",
    "mds-48": "var(--mds-space-48)",
    "mds-64": "var(--mds-space-64)",
    "mds-80": "var(--mds-space-80)",
    "mds-96": "var(--mds-space-96)",
    "mds-120": "var(--mds-space-120)",
    "mds-128": "var(--mds-space-128)",
    "mds-184": "var(--mds-space-184)",
    "mds-control-height-sm": "var(--mds-control-height-sm)",
    "mds-control-height-md": "var(--mds-control-height-md)",
    "mds-control-height-lg": "var(--mds-control-height-lg)",
    "mds-checkbox-size": "var(--mds-checkbox-size)",
    "mds-icon-sm": "var(--mds-icon-sm)",
    "mds-icon-md": "var(--mds-icon-md)",
    "mds-icon-lg": "var(--mds-icon-lg)",
    "mds-button-height-big": "var(--mds-button-height-big)",
    "mds-button-height-small": "var(--mds-button-height-small)",
    "mds-button-height-compact": "var(--mds-button-height-compact)",
    "mds-menu-height-big": "var(--mds-menu-height-big)",
    "mds-menu-height-small": "var(--mds-menu-height-small)",
    "mds-grid-gutter": "var(--mds-grid-gutter)",
    "mds-grid-margin": "var(--mds-grid-margin)",
  },
  // A translucent layer drawn over the existing background, so the colour underneath stays.
  backgroundImage: {
    "mds-inverse-hover":
      "linear-gradient(var(--mds-color-bg-inverse-hover), var(--mds-color-bg-inverse-hover))",
    "mds-select-chevron": "var(--mds-select-chevron)",
  },
  blur: {
    "mds-sm": "var(--mds-blur-sm)",
    "mds-pill": "var(--mds-blur-pill)",
    "mds-hero": "var(--mds-blur-hero)",
  },
  transitionDuration: {
    "mds-control": "var(--mds-duration-control)",
    "mds-element": "var(--mds-duration-element)",
    "mds-enter-short": "var(--mds-duration-enter-short)",
    "mds-enter-long": "var(--mds-duration-enter-long)",
  },
  transitionTimingFunction: {
    "mds-out": "var(--mds-ease-out)",
    "mds-brand": "var(--mds-ease-brand)",
  },
} satisfies NonNullable<Config["theme"]>;
