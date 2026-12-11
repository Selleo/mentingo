import { AUTOMATION_PLACEHOLDER_TYPES, AUTOMATION_VALIDATION_ISSUE_CODES } from "@repo/shared";

export const TEMPLATE_REMOVALS = {
  ARCHIVE: "archive",
  DELETE: "delete",
} as const;

export const TEMPLATE_REMOVAL_CASES = [
  { removal: TEMPLATE_REMOVALS.ARCHIVE, successStatus: 201 },
  { removal: TEMPLATE_REMOVALS.DELETE, successStatus: 200 },
] as const;

export const UNMAPPED_PLACEHOLDER = {
  name: "promo_code",
  label: "Promo code",
  type: AUTOMATION_PLACEHOLDER_TYPES.STRING,
  required: false,
  sampleValue: "SPRING",
} as const;

export const SUBJECT_USING_UNMAPPED_PLACEHOLDER = "Your welcome code: {{ promo_code }}";

export const UNMAPPED_PLACEHOLDER_ISSUE = {
  code: AUTOMATION_VALIDATION_ISSUE_CODES.MISSING_MAPPING,
  placeholder: UNMAPPED_PLACEHOLDER.name,
} as const;

export const MAPPED_PLACEHOLDER_NAME = "courses_link";

export const BODY_WITHOUT_PLACEHOLDERS = "Welcome aboard, we are glad you joined.";
