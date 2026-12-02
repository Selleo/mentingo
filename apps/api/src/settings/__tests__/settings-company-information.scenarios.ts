export const EMPTY_COMPANY_INFORMATION = {
  companyName: "",
  companyShortName: "",
  registeredAddress: "",
  taxNumber: "",
  emailAddress: "",
  courtRegisterNumber: "",
} as const;

export const SAVED_COMPANY_INFORMATION = {
  companyName: "Test Company Ltd",
  companyShortName: "",
  registeredAddress: "123 Test Street, Test City",
  taxNumber: "1234567890",
  emailAddress: "contact@testcompany.com",
  courtRegisterNumber: "KRS0000123456",
} as const;

export const COMPANY_INFORMATION_VIEWERS = {
  ANONYMOUS_VISITOR: "anonymous visitor",
  STUDENT: "student",
} as const;

export const COMPANY_INFORMATION_VIEWER_CASES = [
  { viewer: COMPANY_INFORMATION_VIEWERS.ANONYMOUS_VISITOR },
  { viewer: COMPANY_INFORMATION_VIEWERS.STUDENT },
] as const;

export const PARTIAL_COMPANY_INFORMATION_UPDATES = [
  {
    description: "a single field",
    update: { companyName: "Only Name Updated" },
  },
  {
    description: "several fields",
    update: { companyName: "Updated Company Name", emailAddress: "updated@company.com" },
  },
] as const;

export const INVALID_COMPANY_INFORMATION_UPDATES = [
  { reason: "the company name is a list", body: { companyName: [] } },
  { reason: "the tax number is an object", body: { taxNumber: {} } },
] as const;

export const COMPANY_INFORMATION_NOT_FOUND_MESSAGE = "Company information not found";
