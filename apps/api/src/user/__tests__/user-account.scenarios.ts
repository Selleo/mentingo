import { OnboardingPages, SYSTEM_ROLE_SLUGS } from "@repo/shared";

export const ONBOARDING_PAGE_CASES = Object.values(OnboardingPages).map((page) => ({ page }));

export const ALL_ONBOARDING_PAGES_PENDING = Object.fromEntries(
  Object.values(OnboardingPages).map((page) => [page, false]),
) as Record<OnboardingPages, boolean>;

export const LAST_ADMIN_CHANGE_CASES = [
  { change: "demotes", body: { roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT] } },
  { change: "archives", body: { archived: true } },
];

export const PUBLIC_PROFILE_DETAILS = {
  description: "Teaches distributed systems.",
  contactEmail: "author.contact@account.test",
  contactPhoneNumber: "+48 600 100 200",
  jobTitle: "Principal Engineer",
} as const;

export const UPDATED_JOB_TITLE = "Head of Engineering";
