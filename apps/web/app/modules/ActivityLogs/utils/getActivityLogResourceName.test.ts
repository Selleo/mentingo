import { createInstance } from "i18next";
import { beforeAll, describe, expect, it } from "vitest";

import enTranslations from "~/locales/en/translation.json";

import { getActivityLogResourceName } from "./getActivityLogResourceName";

const i18n = createInstance();
const t = i18n.t.bind(i18n);

beforeAll(async () => {
  await i18n.init({
    lng: "en",
    resources: { en: { translation: enTranslations } },
    interpolation: { escapeValue: false },
  });
});

const buildActivityLog = (
  activityLog: Partial<Parameters<typeof getActivityLogResourceName>[1]>,
): Parameters<typeof getActivityLogResourceName>[1] => ({
  resourceName: null,
  resourceType: null,
  actionType: "update",
  metadata: null,
  ...activityLog,
});

describe("getActivityLogResourceName", () => {
  it("keeps the resource name returned by the API", () => {
    expect(
      getActivityLogResourceName(t, buildActivityLog({ resourceName: "Safety onboarding" })),
    ).toBe("Safety onboarding");
  });

  it.each([
    {
      title: "a switched login method",
      activityLog: {
        resourceType: "integration",
        metadata: { context: { loginMethod: "magicLink" } },
      },
      expectedName: "Login methods: Magic link",
    },
    {
      title: "an integration configured on the environment page",
      activityLog: {
        resourceType: "integration",
        metadata: { context: { integration: "stripe" } },
      },
      expectedName: "Stripe Payment",
    },
    {
      title: "a tool called through MCP",
      activityLog: {
        resourceType: "integration",
        metadata: { context: { tool: "courses.update" } },
      },
      expectedName: "MCP: courses.update",
    },
    {
      title: "the platform settings",
      activityLog: { resourceType: "settings" },
      expectedName: "Platform settings",
    },
    {
      title: "a bulk course update",
      activityLog: {
        resourceType: "course",
        actionType: "bulk_course_status_update",
        metadata: { context: { updatedCount: "3" } },
      },
      expectedName: "3 courses",
    },
    {
      title: "a users import",
      activityLog: {
        resourceType: "user",
        actionType: "users_import",
        metadata: { context: { importedUsersCount: "2" } },
      },
      expectedName: "2 users",
    },
    {
      title: "password emails",
      activityLog: {
        resourceType: "user",
        actionType: "send_password_reset_email",
        metadata: { context: { sentCount: "5" } },
      },
      expectedName: "5 users",
    },
    {
      title: "a bulk course update with the count stored as a number",
      activityLog: {
        resourceType: "course",
        actionType: "bulk_course_category_update",
        metadata: { context: { updatedCount: 4 } },
      },
      expectedName: "4 courses",
    },
  ] as const)("describes $title from its metadata", ({ activityLog, expectedName }) => {
    expect(getActivityLogResourceName(t, buildActivityLog(activityLog))).toBe(expectedName);
  });

  it.each([
    {
      title: "a bulk course update without a count",
      activityLog: { resourceType: "course", actionType: "bulk_course_status_update" },
    },
    {
      title: "a users import with an empty count",
      activityLog: {
        resourceType: "user",
        actionType: "users_import",
        metadata: { context: { importedUsersCount: " " } },
      },
    },
    {
      title: "password emails with a count that is not a number",
      activityLog: {
        resourceType: "user",
        actionType: "resend_password_creation_email",
        metadata: { context: { sentCount: "many" } },
      },
    },
  ] as const)("returns null for $title instead of a zero count", ({ activityLog }) => {
    expect(getActivityLogResourceName(t, buildActivityLog(activityLog))).toBeNull();
  });

  it("returns null when an integration change has no details, as in entries logged before", () => {
    expect(
      getActivityLogResourceName(t, buildActivityLog({ resourceType: "integration" })),
    ).toBeNull();
  });
});
