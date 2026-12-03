import type { AccessibilitySettings } from "./accessibilitySettings.types";

export const ACCESSIBILITY_SETTINGS_STORAGE_KEY = "accessibility-settings";

// Keep this function self-contained (no imports or outer variables): it is also inlined as
// source into the pre-paint script below, which runs before the app bundle loads.
export function applyAccessibilitySettings(
  root: HTMLElement,
  settings: Partial<AccessibilitySettings>,
) {
  root.toggleAttribute("data-a11y-high-contrast", settings.highContrast === true);
  root.toggleAttribute("data-a11y-underline-links", settings.underlineLinks === true);
  root.toggleAttribute("data-a11y-dyslexia-font", settings.dyslexiaFont === true);
  root.toggleAttribute("data-a11y-grayscale", settings.grayscale === true);

  // Only the non-default sizes have CSS rules, so an unknown stored value leaves the default size.
  if (typeof settings.textSize === "string") {
    root.setAttribute("data-a11y-text-size", settings.textSize);
  } else {
    root.removeAttribute("data-a11y-text-size");
  }

  if (typeof settings.reduceMotion === "boolean") {
    root.setAttribute("data-a11y-reduce-motion", String(settings.reduceMotion));
  } else {
    root.removeAttribute("data-a11y-reduce-motion");
  }
}

// Reads the persisted Zustand state ({ state, version }) and applies it before first paint, so a
// reload does not flash default text size or colours. Storage errors leave the defaults.
export const ACCESSIBILITY_SETTINGS_PRE_PAINT_SCRIPT = `(function(){try{var stored=JSON.parse(localStorage.getItem(${JSON.stringify(
  ACCESSIBILITY_SETTINGS_STORAGE_KEY,
)})||"null");if(stored&&stored.state){(${applyAccessibilitySettings.toString()})(document.documentElement,stored.state);}}catch(error){}})();`;
