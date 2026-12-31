import { COMPANY_DETAILS_LIMITS } from "@repo/shared";
import { z } from "zod";

import { BILLING_LANGUAGES } from "./billing.constants";

const { COMPANY_NAME, ADDRESS, TAX_ID, EMAIL } = COMPANY_DETAILS_LIMITS;
const requiredKey = "tenantSubscription.company.validation.required";
const tooLongKey = "tenantSubscription.company.validation.tooLong";

export const companyDetailsSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(COMPANY_NAME.MIN, requiredKey)
    .max(COMPANY_NAME.MAX, tooLongKey),
  countryCode: z.string().length(2, requiredKey),
  taxId: z.string().trim().min(TAX_ID.MIN, requiredKey).max(TAX_ID.MAX, tooLongKey),
  address: z.string().trim().min(ADDRESS.MIN, requiredKey).max(ADDRESS.MAX, tooLongKey),
  billingEmail: z
    .string()
    .trim()
    .email("tenantSubscription.company.validation.email")
    .max(EMAIL.MAX, tooLongKey),
  language: z.nativeEnum(BILLING_LANGUAGES),
});

export type CompanyDetails = z.infer<typeof companyDetailsSchema>;
