import { matchesRequirement, PERMISSIONS, type PermissionKey } from "@repo/shared";

import { findMatchingRoute, getNavigationConfig, mapNavigationItems } from "../navigationConfig";

import type { NavigationItem, NavigationGroups } from "../navigationConfig";
import type { TFunction } from "i18next";

describe("findMatchingRoute", () => {
  it("does not require role permissions for authenticated Assistant routes", () => {
    for (const path of ["assistant", "assistant/thread-id"]) {
      expect(findMatchingRoute(path)).toEqual({});
      expect(matchesRequirement([], findMatchingRoute(path))).toBe(true);
    }
  });
  it("protects both AI conversation routes", () => {
    for (const path of ["admin/ai-conversations", "admin/ai-conversations/thread-id"]) {
      expect(findMatchingRoute(path)).toEqual({ allOf: [PERMISSIONS.AI_THREAD_READ] });
      expect(matchesRequirement([], findMatchingRoute(path))).toBe(false);
      expect(matchesRequirement([PERMISSIONS.COURSE_READ], findMatchingRoute(path))).toBe(false);
      expect(matchesRequirement([PERMISSIONS.AI_THREAD_READ], findMatchingRoute(path))).toBe(true);
    }
  });
  it("should find exact matches", () => {
    const requirement = findMatchingRoute("admin/courses");
    expect(requirement).toEqual({
      anyOf: [PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN],
    });
  });

  it("should handle wildcard patterns", () => {
    const requirement = findMatchingRoute("admin/users/123");
    expect(requirement).toEqual({
      allOf: [PERMISSIONS.USER_MANAGE],
    });
  });

  it("should return undefined for non-existing routes", () => {
    const requirement = findMatchingRoute("non/existing/route");
    expect(requirement).toBeUndefined();
  });

  it("should find learning path routes", () => {
    expect(findMatchingRoute("development-paths")).toEqual({
      anyOf: [PERMISSIONS.LEARNING_PATH_READ, PERMISSIONS.MANAGED_GROUP_RESULTS_READ],
    });
  });

  it("should find calendar routes", () => {
    expect(findMatchingRoute("calendar")).toEqual({
      anyOf: [PERMISSIONS.CALENDAR_READ],
    });
  });

  it("should find admin learning path routes", () => {
    expect(findMatchingRoute("admin/development-paths/new")).toEqual({
      allOf: [PERMISSIONS.LEARNING_PATH_CREATE],
    });
  });
});

describe("mapNavigationItems", () => {
  it("should correctly map navigation items with access requirements", () => {
    const items: NavigationItem[] = [
      {
        label: "courses",
        path: "admin/courses",
        iconName: "Course",
      },
    ];

    const groups: NavigationGroups[] = [
      {
        title: "test",
        items,
      },
    ];

    const mappedGroups = mapNavigationItems(groups);
    const mapped = mappedGroups[0].items;

    expect(mapped[0]).toEqual({
      label: "courses",
      path: "admin/courses",
      iconName: "Course",
      link: "/admin/courses",
      accessRequirement: {
        anyOf: [PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN],
      },
    });
  });

  it("should handle items with wildcard routes", () => {
    const items: NavigationItem[] = [
      {
        label: "users",
        path: "admin/users",
        iconName: "User",
      },
    ];

    const groups: NavigationGroups[] = [
      {
        title: "test",
        items,
      },
    ];

    const mappedGroups = mapNavigationItems(groups);
    const mapped = mappedGroups[0].items;

    expect(mapped[0].accessRequirement).toEqual({
      allOf: [PERMISSIONS.USER_MANAGE],
    });
  });

  it("should preserve all original item properties", () => {
    const items: NavigationItem[] = [
      {
        label: "dashboard",
        path: "",
        iconName: "Dashboard",
      },
    ];

    const groups: NavigationGroups[] = [
      {
        title: "test",
        items,
      },
    ];

    const mappedGroups = mapNavigationItems(groups);
    const mapped = mappedGroups[0].items;

    expect(mapped[0]).toMatchObject({
      label: "dashboard",
      path: "",
      iconName: "Dashboard",
      link: "/",
      accessRequirement: expect.any(Object),
    });
  });

  it("should prefer explicit item access requirements over route requirements", () => {
    const items: NavigationItem[] = [
      {
        label: "courses",
        path: "courses",
        iconName: "Course",
        accessRequirement: {
          anyOf: [PERMISSIONS.COURSE_READ],
        },
      },
    ];

    const groups: NavigationGroups[] = [
      {
        title: "test",
        items,
      },
    ];

    const mappedGroups = mapNavigationItems(groups);
    const mapped = mappedGroups[0].items;

    expect(mapped[0].accessRequirement).toEqual({
      anyOf: [PERMISSIONS.COURSE_READ],
    });
  });

  it("should handle items without matching routes", () => {
    const items: NavigationItem[] = [
      {
        label: "invalid",
        path: "non/existing/route",
        iconName: "Course",
      },
    ];

    const groups: NavigationGroups[] = [
      {
        title: "test",
        items,
      },
    ];

    const mappedGroups = mapNavigationItems(groups);
    const mapped = mappedGroups[0].items;

    expect(mapped[0].accessRequirement).toBeUndefined();
  });
});

describe("getNavigationConfig", () => {
  const t = ((key: string) => key) as TFunction;

  const getManageSection = (canManageTenants = false) =>
    getNavigationConfig(
      t,
      false,
      false,
      false,
      true,
      false,
      true,
      true,
      false,
      false,
      true,
      false,
      canManageTenants,
    ).find((group) => group.title === "navigationSideBar.manage");

  it("ends the Manage section with organizations", () => {
    const paths = getManageSection(true)?.items.map((item) => item.path);

    expect(paths?.at(-1)).toBe("super-admin/tenants");
  });

  it("groups quiz grading, gamification and activity logs under Oversight", () => {
    const oversight = getNavigationConfig(
      t,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ).find((group) => group.title === "navigationSideBar.oversight");

    expect(oversight?.isExpandable).toBe(true);
    expect(oversight?.items.map((item) => item.path)).toEqual([
      "quiz-grading",
      "admin/gamification",
      "admin/activity-logs",
    ]);
    for (const item of oversight?.items ?? []) {
      expect(item.accessRequirement).toEqual(findMatchingRoute(item.path));
    }
  });

  it("lists organizations only for admins of the managing tenant", () => {
    const paths = getManageSection(false)?.items.map((item) => item.path);

    expect(paths).not.toContain("super-admin/tenants");
  });

  it("gates every Manage item by the requirement of its own route", () => {
    const section = getManageSection(true);

    expect(section?.restrictedAccessRequirement).toBeUndefined();
    const singleRouteItems = section?.items.filter((item) => item.path !== "admin/users") ?? [];

    expect(singleRouteItems.map((item) => item.path)).toEqual([
      "reports",
      "admin/automations",
      "phishing",
      "admin/promotion-codes",
      "super-admin/tenants",
    ]);
    for (const item of singleRouteItems) {
      expect(item.accessRequirement).toBeDefined();
      expect(item.accessRequirement).toEqual(findMatchingRoute(item.path));
    }
  });

  it("shows users and groups as one entry to anyone who manages either", () => {
    const people = getManageSection()?.items[0];

    expect(people).toMatchObject({
      label: "navigationSideBar.usersAndGroups",
      path: "admin/users",
      activePaths: ["/admin/users", "/admin/groups"],
    });
    expect(matchesRequirement([PERMISSIONS.USER_MANAGE], people?.accessRequirement)).toBe(true);
    expect(matchesRequirement([PERMISSIONS.GROUP_MANAGE], people?.accessRequirement)).toBe(true);
    expect(matchesRequirement([PERMISSIONS.COURSE_READ], people?.accessRequirement)).toBe(false);
  });

  it("opens groups for people who manage only groups", () => {
    const manage = getNavigationConfig(t).find(
      (group) => group.title === "navigationSideBar.manage",
    );

    expect(manage?.items[0].path).toBe("admin/groups");
  });

  it("keeps course categories out of the menu, under the Courses entry", () => {
    const items = getNavigationConfig(t).flatMap((group) => group.items);

    expect(items.some((item) => item.path === "admin/categories")).toBe(false);
    expect(items.find((item) => item.path === "courses")?.activePaths).toContain(
      "/admin/categories",
    );
  });

  it.each<{ permissions: PermissionKey[] }>([
    { permissions: [] },
    { permissions: [PERMISSIONS.USER_MANAGE] },
    { permissions: [PERMISSIONS.AI_THREAD_READ] },
  ])(
    "shows one Assistant entry that also covers AI conversations: $permissions",
    ({ permissions }) => {
      const visibleAiItems = mapNavigationItems(getNavigationConfig(t))
        .flatMap((group) => group.items)
        .filter((item) => ["assistant", "admin/ai-conversations"].includes(item.path))
        .filter((item) => matchesRequirement(permissions, item.accessRequirement));

      expect(visibleAiItems.map((item) => item.path)).toEqual(["assistant"]);
      expect(visibleAiItems[0]?.activePaths).toContain("/admin/ai-conversations");
    },
  );

  it("gates activity logs in the navigation by the activity log permission", () => {
    const groups = getNavigationConfig(t);
    const activityLogs = groups
      .flatMap((group) => group.items)
      .find((item) => item.path === "admin/activity-logs");

    expect(activityLogs?.accessRequirement).toEqual({ allOf: [PERMISSIONS.ACTIVITY_LOG_READ] });
    expect(findMatchingRoute("admin/activity-logs")).toEqual({
      allOf: [PERMISSIONS.ACTIVITY_LOG_READ],
    });
  });

  it("should hide phishing until the tenant capability is enabled", () => {
    const groups = getNavigationConfig(t);

    expect(groups.flatMap((group) => group.items).some((item) => item.path === "phishing")).toBe(
      false,
    );
  });

  it("should show enabled phishing with its permission requirements", () => {
    const groups = getNavigationConfig(t, false, false, false, false, false, true);
    const phishing = groups
      .flatMap((group) => group.items)
      .find((item) => item.path === "phishing");

    expect(phishing?.accessRequirement).toEqual({
      anyOf: [PERMISSIONS.PHISHING_MANAGE, PERMISSIONS.PHISHING_REPORT_READ],
    });
  });

  it("shows leaderboards only when enabled and gates them by the leaderboard permission", () => {
    const leaderboardsItem = (isLeaderboardsEnabled: boolean) =>
      mapNavigationItems(
        getNavigationConfig(
          t,
          false,
          false,
          false,
          false,
          false,
          false,
          false,
          false,
          isLeaderboardsEnabled,
        ),
      )
        .flatMap((group) => group.items)
        .find((item) => item.path === "leaderboards");

    expect(leaderboardsItem(false)).toBeUndefined();
    expect(leaderboardsItem(true)?.accessRequirement).toEqual({
      allOf: [PERMISSIONS.GAMIFICATION_LEADERBOARD_READ],
    });
  });

  it("shows the forum only when it is enabled and gates it by the forum read permission", () => {
    const forumItem = (isForumEnabled: boolean) =>
      mapNavigationItems(
        getNavigationConfig(
          t,
          false,
          false,
          false,
          false,
          false,
          false,
          false,
          false,
          false,
          false,
          isForumEnabled,
        ),
      )
        .flatMap((group) => group.items)
        .find((item) => item.path === "forum");

    expect(forumItem(false)).toBeUndefined();
    expect(forumItem(true)?.accessRequirement).toEqual({ allOf: [PERMISSIONS.FORUM_READ] });
    expect(findMatchingRoute("forum/topics/topic-id")).toEqual({
      allOf: [PERMISSIONS.FORUM_READ],
    });
  });

  const getCourseItems = (shouldShowLearningPaths: boolean) =>
    getNavigationConfig(t, false, false, false, false, shouldShowLearningPaths)[0].items;

  it("lists learning paths only when asked to", () => {
    const hasPaths = (shouldShowLearningPaths: boolean) =>
      getCourseItems(shouldShowLearningPaths).some((item) => item.path === "development-paths");

    expect(hasPaths(false)).toBe(false);
    expect(hasPaths(true)).toBe(true);
  });

  it("should link Group Managers to the regular courses route", () => {
    const items = getCourseItems(false);
    const coursesItem = items.find((item) => item.path === "courses");

    expect(coursesItem?.accessRequirement).toEqual({
      anyOf: [PERMISSIONS.COURSE_READ, PERMISSIONS.MANAGED_GROUP_RESULTS_READ],
    });
    expect(items.some((item) => item.path === "admin/courses")).toBe(false);
  });
});
