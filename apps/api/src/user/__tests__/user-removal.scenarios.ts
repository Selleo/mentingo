export const DELETED_USER_PROFILE = {
  firstName: "deleted user",
  lastName: "deleted user",
  emailDomain: "@user.com",
} as const;

export const DELETION_REFUSED_TARGETS = {
  THE_ACTING_ADMIN: "the acting admin",
  ANOTHER_ADMIN: "another admin",
  A_CONTENT_CREATOR: "a content creator",
} as const;

export const DELETION_REFUSAL_CASES = Object.values(DELETION_REFUSED_TARGETS).map((target) => ({
  target,
}));

export const ENROLLMENT_KINDS = {
  COMPLETED_FREE: "a completed free enrollment",
  IN_PROGRESS_FREE: "an unfinished free enrollment",
  IN_PROGRESS_PAID: "an unfinished paid enrollment",
} as const;

export const STATISTICS_BEFORE_DELETION = {
  completedCourseStudentCount: 1,
  freePurchasedCount: 1,
  paidPurchasedCount: 1,
} as const;

export const STATISTICS_DEFLATION_CASES = [
  {
    enrollment: ENROLLMENT_KINDS.COMPLETED_FREE,
    expectedStatistics: {
      completedCourseStudentCount: 0,
      freePurchasedCount: 0,
      paidPurchasedCount: 1,
    },
  },
  {
    enrollment: ENROLLMENT_KINDS.IN_PROGRESS_FREE,
    expectedStatistics: {
      completedCourseStudentCount: 1,
      freePurchasedCount: 0,
      paidPurchasedCount: 1,
    },
  },
  {
    enrollment: ENROLLMENT_KINDS.IN_PROGRESS_PAID,
    expectedStatistics: {
      completedCourseStudentCount: 1,
      freePurchasedCount: 1,
      paidPurchasedCount: 0,
    },
  },
];

export const ENROLLMENT_PAYMENT_ID = "pi_user_removal_test";
export const ENROLLMENT_COMPLETED_AT = "2026-03-01T00:00:00.000Z";
export const USER_DELETED_AT = "2026-03-02T00:00:00.000Z";
