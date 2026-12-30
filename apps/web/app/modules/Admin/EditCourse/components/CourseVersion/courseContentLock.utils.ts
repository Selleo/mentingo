/**
 * Controls whose activation changes content: toggles, choices and file pickers. Drag handles are
 * left out: a draft started mid-drag reloads the list and drops the dragged item, so a reorder
 * starts the draft when it is saved instead.
 */
const EDITING_CONTROL_SELECTOR = [
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="combobox"]',
  '[role="slider"]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="file"]',
  "select",
].join(",");

const TEXT_FIELD_SELECTOR = 'input, textarea, [contenteditable="true"], [contenteditable=""]';

/** Keys that only move around, open or close things; everything else typed into a field edits it. */
const NAVIGATION_KEYS = new Set([
  "Tab",
  "Escape",
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "CapsLock",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

const ACTIVATION_KEYS = new Set(["Enter", " "]);

export const isEditingTarget = (
  target: EventTarget | null,
  { includeTextFields }: { includeTextFields: boolean },
) => {
  if (!(target instanceof Element)) return false;
  if (target.closest(EDITING_CONTROL_SELECTOR)) return true;

  return includeTextFields && Boolean(target.closest(TEXT_FIELD_SELECTOR));
};

/** A key press that types into a field, or activates a toggle, choice or drag handle. */
export const isEditingKey = (event: KeyboardEvent) => {
  const isShortcut = event.metaKey || event.ctrlKey;
  const isCopyOrSelect = isShortcut && ["c", "a"].includes(event.key.toLowerCase());

  if (NAVIGATION_KEYS.has(event.key) || isCopyOrSelect) return false;
  if (ACTIVATION_KEYS.has(event.key) && isEditingTarget(event.target, { includeTextFields: false }))
    return true;

  return isEditingTarget(event.target, { includeTextFields: true });
};
