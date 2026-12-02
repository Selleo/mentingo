import { FORM_FIELD_TYPES, SUPPORTED_LANGUAGES } from "@repo/shared";

import type { UpsertRegistrationFormField } from "src/settings/schemas/registration-form.schema";

export const TERMS_CONSENT_FIELD = {
  type: FORM_FIELD_TYPES.CHECKBOX,
  label: {
    [SUPPORTED_LANGUAGES.EN]: "I accept the terms",
    [SUPPORTED_LANGUAGES.PL]: "Akceptuję regulamin",
  },
  baseLanguage: SUPPORTED_LANGUAGES.EN,
  availableLocales: [SUPPORTED_LANGUAGES.EN, SUPPORTED_LANGUAGES.PL],
  required: true,
  displayOrder: 3,
  archived: false,
} satisfies UpsertRegistrationFormField;

export const NEWSLETTER_CONSENT_FIELD = {
  type: FORM_FIELD_TYPES.CHECKBOX,
  label: { [SUPPORTED_LANGUAGES.EN]: "Send me the newsletter" },
  required: false,
  displayOrder: 7,
  archived: false,
} satisfies UpsertRegistrationFormField;

export const LABEL_RESOLUTIONS = {
  TRANSLATION: "translation",
  BASE_LANGUAGE_FALLBACK: "base language fallback",
} as const;

export const LOCALIZED_TERMS_LABEL_CASES = [
  {
    language: SUPPORTED_LANGUAGES.PL,
    resolution: LABEL_RESOLUTIONS.TRANSLATION,
    expectedLabel: "Akceptuję regulamin",
  },
  {
    language: SUPPORTED_LANGUAGES.EN,
    resolution: LABEL_RESOLUTIONS.TRANSLATION,
    expectedLabel: "I accept the terms",
  },
  {
    language: SUPPORTED_LANGUAGES.DE,
    resolution: LABEL_RESOLUTIONS.BASE_LANGUAGE_FALLBACK,
    expectedLabel: "I accept the terms",
  },
] as const;

export const INVALID_REGISTRATION_FORM_UPDATES = [
  {
    reason: "a field has no label",
    body: { fields: [{ ...NEWSLETTER_CONSENT_FIELD, label: {} }] },
  },
  {
    reason: "a field is labelled only in an unsupported language",
    body: { fields: [{ ...NEWSLETTER_CONSENT_FIELD, label: { xx: "Send me the newsletter" } }] },
  },
  {
    reason: "a field has an unsupported type",
    body: { fields: [{ ...NEWSLETTER_CONSENT_FIELD, type: "text" }] },
  },
] as const;
