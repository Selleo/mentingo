import { SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";

const SUBSCRIBED_TO_EVERYTHING = {
  adminNewUserNotification: true,
  adminFinishedCourseNotification: true,
  adminOverdueCourseNotification: true,
};

const SUBSCRIBED_TO_NOTHING = {
  adminNewUserNotification: false,
  adminFinishedCourseNotification: false,
  adminOverdueCourseNotification: false,
};

export const RECIPIENT_ROSTER = {
  SUBSCRIBED_ADMIN: {
    roleSlug: SYSTEM_ROLE_SLUGS.ADMIN,
    email: "subscribed.admin@recipients.test",
    notificationSettings: SUBSCRIBED_TO_EVERYTHING,
    deleted: false,
    inOtherTenant: false,
  },
  NEWLY_REGISTERED_ADMIN: {
    roleSlug: SYSTEM_ROLE_SLUGS.ADMIN,
    email: "new.admin@recipients.test",
    notificationSettings: SUBSCRIBED_TO_EVERYTHING,
    deleted: false,
    inOtherTenant: false,
  },
  UNSUBSCRIBED_ADMIN: {
    roleSlug: SYSTEM_ROLE_SLUGS.ADMIN,
    email: "unsubscribed.admin@recipients.test",
    notificationSettings: SUBSCRIBED_TO_NOTHING,
    deleted: false,
    inOtherTenant: false,
  },
  DELETED_ADMIN: {
    roleSlug: SYSTEM_ROLE_SLUGS.ADMIN,
    email: "deleted.admin@recipients.test",
    notificationSettings: SUBSCRIBED_TO_EVERYTHING,
    deleted: true,
    inOtherTenant: false,
  },
  OTHER_TENANT_ADMIN: {
    roleSlug: SYSTEM_ROLE_SLUGS.ADMIN,
    email: "other.tenant.admin@recipients.test",
    notificationSettings: SUBSCRIBED_TO_EVERYTHING,
    deleted: false,
    inOtherTenant: true,
  },
  SUBSCRIBED_CONTENT_CREATOR: {
    roleSlug: SYSTEM_ROLE_SLUGS.CONTENT_CREATOR,
    email: "creator@recipients.test",
    notificationSettings: SUBSCRIBED_TO_EVERYTHING,
    deleted: false,
    inOtherTenant: false,
  },
  STUDENT: {
    roleSlug: SYSTEM_ROLE_SLUGS.STUDENT,
    email: "student@recipients.test",
    notificationSettings: SUBSCRIBED_TO_EVERYTHING,
    deleted: false,
    inOtherTenant: false,
  },
  DELETED_STUDENT: {
    roleSlug: SYSTEM_ROLE_SLUGS.STUDENT,
    email: "deleted.student@recipients.test",
    notificationSettings: SUBSCRIBED_TO_NOTHING,
    deleted: true,
    inOtherTenant: false,
  },
} as const;

export type RosterMemberKey = keyof typeof RECIPIENT_ROSTER;

export const RECIPIENT_QUERIES = {
  NEW_USER_NOTIFICATION: "admins notified about a new user",
  FINISHED_COURSE_NOTIFICATION: "admins notified about a finished course",
  OVERDUE_COURSE_NOTIFICATION: "admins notified about an overdue course",
  ADMINS_WITH_SETTINGS: "admins with their settings",
  STUDENT_EMAILS: "students among the requested users",
} as const;

export const RECIPIENT_QUERY_CASES: {
  query: (typeof RECIPIENT_QUERIES)[keyof typeof RECIPIENT_QUERIES];
  expectedRecipients: RosterMemberKey[];
}[] = [
  {
    query: RECIPIENT_QUERIES.NEW_USER_NOTIFICATION,
    expectedRecipients: ["SUBSCRIBED_ADMIN"],
  },
  {
    query: RECIPIENT_QUERIES.FINISHED_COURSE_NOTIFICATION,
    expectedRecipients: ["SUBSCRIBED_ADMIN", "NEWLY_REGISTERED_ADMIN"],
  },
  {
    query: RECIPIENT_QUERIES.OVERDUE_COURSE_NOTIFICATION,
    expectedRecipients: ["SUBSCRIBED_ADMIN", "NEWLY_REGISTERED_ADMIN"],
  },
  {
    query: RECIPIENT_QUERIES.ADMINS_WITH_SETTINGS,
    expectedRecipients: ["SUBSCRIBED_ADMIN", "NEWLY_REGISTERED_ADMIN", "UNSUBSCRIBED_ADMIN"],
  },
  {
    query: RECIPIENT_QUERIES.STUDENT_EMAILS,
    expectedRecipients: ["STUDENT"],
  },
];

export const DEFAULT_EMAIL_BRANDING = {
  primaryColor: "#4796FD",
  companyName: "Mentingo.com",
} as const;

export const OVERDUE_RECIPIENT_BRANDING_CASES = [
  {
    branding: "the default colour when the tenant has none",
    tenantPrimaryColor: null,
    expectedPrimaryColor: DEFAULT_EMAIL_BRANDING.primaryColor,
  },
  {
    branding: "the tenant's colour",
    tenantPrimaryColor: "#112233",
    expectedPrimaryColor: "#112233",
  },
];

export const RECIPIENT_LANGUAGE = SUPPORTED_LANGUAGES.DE;
