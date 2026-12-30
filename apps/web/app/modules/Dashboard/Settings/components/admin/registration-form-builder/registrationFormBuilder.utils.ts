import { SUPPORTED_LANGUAGES } from "@repo/shared";
import { escape } from "lodash-es";
import { z } from "zod";

import type { RegistrationFormFieldType } from "@repo/shared";
import type { UpdateRegistrationFormBody } from "~/api/generated-api";

const CHECKBOX_FIELD_TYPE = "checkbox" satisfies RegistrationFormFieldType;

const fieldSchema = z.object({
  id: z.string().optional(),
  type: z.literal(CHECKBOX_FIELD_TYPE),
  label: z.record(z.nativeEnum(SUPPORTED_LANGUAGES), z.string()),
  required: z.boolean(),
  displayOrder: z.number(),
  archived: z.boolean(),
});

export const registrationFormSchema = z.object({
  fields: z.array(fieldSchema).superRefine((fields, ctx) => {
    fields.forEach((field, index) => {
      for (const language of Object.values(SUPPORTED_LANGUAGES)) {
        if (!escape(field.label[language])) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [index, "label", language],
            message: "registrationFormBuilder.validation.labelRequired",
          });
        }
      }
    });
  }),
});

export type RegistrationFormValues = z.infer<typeof registrationFormSchema>;

export const createEmptyField = (
  displayOrder: number,
): RegistrationFormValues["fields"][number] => ({
  type: CHECKBOX_FIELD_TYPE,
  required: false,
  displayOrder,
  archived: false,
  label: Object.fromEntries(Object.values(SUPPORTED_LANGUAGES).map((lang) => [lang, ""])),
});

export const buildUpdateRegistrationFormBody = (
  fields: RegistrationFormValues["fields"],
): UpdateRegistrationFormBody => ({
  fields: fields.map((field, index) => ({
    id: field.id,
    type: CHECKBOX_FIELD_TYPE,
    required: field.required,
    archived: field.archived,
    displayOrder: index,
    label: field.label,
  })),
});
