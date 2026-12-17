import {
  matchesRequirement,
  PERMISSIONS,
  SYSTEM_ROLE_SLUGS,
  type PermissionKey,
  requireDefined,
} from "@repo/shared";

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
      false,
      false,
      [],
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
      [],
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
    for (const item of section?.items ?? []) {
      expect(item.accessRequirement).toBeDefined();
      expect(item.accessRequirement).toEqual(findMatchingRoute(item.path));
    }
  });

  const forRoles = (roleSlugs: string[]) =>
    getNavigationConfig(t, false, false, false, false, false, false, false, roleSlugs);

  it("groups both AI destinations under one expandable section for admins", () => {
    const groups = forRoles([SYSTEM_ROLE_SLUGS.ADMIN]);
    const aiGroups = groups.filter((group) =>
      group.items.some((item) => ["assistant", "admin/ai-conversations"].includes(item.path)),
    );
    expect(aiGroups).toHaveLength(1);
    expect(aiGroups[0]).toMatchObject({
      title: "navigationSideBar.ai",
      icon: "AiMentor",
      isExpandable: true,
    });
    expect(aiGroups[0].restrictedAccessRequirement).toBeUndefined();
    expect(aiGroups[0].items.map(({ label, path }) => ({ label, path }))).toEqual([
      { label: "navigationSideBar.aiAssistant", path: "assistant" },
      { label: "aiConversations.title", path: "admin/ai-conversations" },
    ]);
  });

  it.each<{ permissions: PermissionKey[]; visiblePaths: string[] }>([
    { permissions: [], visiblePaths: ["assistant"] },
    { permissions: [PERMISSIONS.COURSE_READ], visiblePaths: ["assistant"] },
    { permissions: [PERMISSIONS.USER_MANAGE], visiblePaths: ["assistant"] },
    {
      permissions: [PERMISSIONS.AI_THREAD_READ],
      visiblePaths: ["assistant", "admin/ai-conversations"],
    },
  ])(
    "shows Assistant to every authenticated permission set while preserving history oversight: $visiblePaths",
    ({ permissions, visiblePaths }) => {
      const aiGroup = requireDefined(
        mapNavigationItems(forRoles([SYSTEM_ROLE_SLUGS.ADMIN])).find(
          (group) => group.title === "navigationSideBar.ai",
        ),
        "AI navigation group not found",
      );
      const groupVisible = matchesRequirement(permissions, aiGroup.restrictedAccessRequirement);
      expect(groupVisible).toBe(visiblePaths.length > 0);
      const visibleItems = groupVisible
        ? aiGroup.items.filter((item) => matchesRequirement(permissions, item.accessRequirement))
        : [];
      expect(visibleItems.map((item) => item.path)).toEqual(visiblePaths);
    },
  );

  it.each([
    [SYSTEM_ROLE_SLUGS.STUDENT],
    [SYSTEM_ROLE_SLUGS.CONTENT_CREATOR],
    [SYSTEM_ROLE_SLUGS.TRAINER],
    [SYSTEM_ROLE_SLUGS.GROUP_MANAGER],
    ["custom-role"],
    [],
  ])("uses a standalone Assistant for non-admin roles %j", (...roleSlugs) => {
    const groups = forRoles(roleSlugs);
    expect(groups.some((group) => group.title === "navigationSideBar.ai")).toBe(false);
    const assistant = groups.find((group) => group.items.some((item) => item.path === "assistant"));
    expect(assistant).toMatchObject({
      isExpandable: false,
      items: [{ path: "assistant", accessRequirement: {} }],
    });
    expect(matchesRequirement([], assistant?.restrictedAccessRequirement)).toBe(true);
    expect(matchesRequirement([], assistant?.items[0].accessRequirement)).toBe(true);
  });

  it("groups multi-role admins while keeping Conversations independently permission-gated", () => {
    const group = requireDefined(
      forRoles([SYSTEM_ROLE_SLUGS.STUDENT, SYSTEM_ROLE_SLUGS.ADMIN]).find(
        (item) => item.title === "navigationSideBar.ai",
      ),
      "AI navigation group not found",
    );
    expect(group.isExpandable).toBe(true);
    expect(matchesRequirement([], group.items[0].accessRequirement)).toBe(true);
    expect(matchesRequirement([], group.items[1].accessRequirement)).toBe(false);
    expect(matchesRequirement([PERMISSIONS.AI_THREAD_READ], group.items[1].accessRequirement)).toBe(
      true,
    );
  });

  it("retains a permission-authorized standalone Conversations destination for custom non-admin roles", () => {
    const groups = forRoles(["custom-reviewer"]);
    const conversations = requireDefined(
      groups.find((group) => group.items.some((item) => item.path === "admin/ai-conversations")),
      "Conversations navigation group not found",
    );
    expect(conversations.isExpandable).toBe(false);
    expect(conversations.items).toHaveLength(1);
    expect(matchesRequirement([], conversations.restrictedAccessRequirement)).toBe(false);
    expect(
      matchesRequirement([PERMISSIONS.AI_THREAD_READ], conversations.restrictedAccessRequirement),
    ).toBe(true);
    expect(
      matchesRequirement([PERMISSIONS.AI_THREAD_READ], conversations.items[0].accessRequirement),
    ).toBe(true);
  });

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
    const groups = getNavigationConfig(t, false, false, false, false, false, false, true);
    const phishing = groups.find((group) => group.items.some((item) => item.path === "phishing"));

    expect(phishing?.restrictedAccessRequirement).toEqual({
      anyOf: [PERMISSIONS.PHISHING_MANAGE, PERMISSIONS.PHISHING_REPORT_READ],
    });
    expect(phishing?.items[0].accessRequirement).toEqual(phishing?.restrictedAccessRequirement);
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
          [],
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
          [],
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

  const getCourseItems = (isLearningPathsEnabled: boolean, shouldShowLearningPaths: boolean) =>
    getNavigationConfig(
      t,
      false,
      false,
      false,
      false,
      isLearningPathsEnabled,
      shouldShowLearningPaths,
    )[0].items;

  it("should hide learning paths when the feature is disabled", () => {
    const items = getCourseItems(false, true);

    expect(items.some((item) => item.path === "development-paths")).toBe(false);
  });

  it("should hide learning paths when students have no available paths", () => {
    const items = getCourseItems(true, false);

    expect(items.some((item) => item.path === "development-paths")).toBe(false);
  });

  it("should show learning paths when enabled and available", () => {
    const items = getCourseItems(true, true);

    expect(items.some((item) => item.path === "development-paths")).toBe(true);
  });

  it("should link Group Managers to the regular courses route", () => {
    const items = getCourseItems(false, false);
    const coursesItem = items.find((item) => item.path === "courses");

    expect(coursesItem?.accessRequirement).toEqual({
      anyOf: [PERMISSIONS.COURSE_READ, PERMISSIONS.MANAGED_GROUP_RESULTS_READ],
    });
    expect(items.some((item) => item.path === "admin/courses")).toBe(false);
  });
});
