import { AxiosError } from "axios";

import type { ApiErrorResponse } from "~/api/types";

const DRAFT_REQUIRED_ERROR = "courseVersion.errors.draftRequired";

/** Controls whose activation changes content: toggles, choices, file pickers and drag handles. */
const EDITING_CONTROL_SELECTOR = [
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="combobox"]',
  '[role="slider"]',
  '[aria-roledescription="sortable"]',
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

export const isDraftRequiredError = (error: unknown) => {
  if (!(error instanceof AxiosError)) return false;

  const message = (error.response?.data as ApiErrorResponse | undefined)?.message;
  const messages = Array.isArray(message) ? message : [message];

  return messages.includes(DRAFT_REQUIRED_ERROR);
};
