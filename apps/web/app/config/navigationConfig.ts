import { PERMISSIONS } from "@repo/shared";

import { NAVIGATION_HANDLES } from "../../e2e/data/navigation/handles";

import { routeAccessConfig } from "./routeAccessConfig";

import type { TFunction } from "i18next";
import type { PermissionRequirement } from "~/common/permissions/permission.utils";
import type { IconName } from "~/types/shared";

export interface BaseMenuItem {
  label: string;
  accessRequirement?: PermissionRequirement;
  testId?: string;
}

export interface LeafMenuItem extends BaseMenuItem {
  link: string;
  iconName: IconName;
  activePaths?: string[];
}

export type MenuItemType = LeafMenuItem;

export type NavigationItem = {
  label: string;
  path: string;
  iconName: IconName;
  /** Further paths that highlight this entry, for pages reached through it. */
  activePaths?: string[];
  accessRequirement?: PermissionRequirement;
  testId?: string;
};

export type NavigationGroups = {
  title: string;
  icon?: IconName;
  isExpandable?: boolean;
  restrictedAccessRequirement?: PermissionRequirement;
  testId?: string;
  items: NavigationItem[];
};

export const COURSES_ENTRY_ACCESS: PermissionRequirement = {
  anyOf: [PERMISSIONS.COURSE_READ, PERMISSIONS.MANAGED_GROUP_RESULTS_READ],
};

export const getNavigationConfig = (
  t: TFunction,
  isQAEnabled = false,
  isNewsEnabled = false,
  isArticlesEnabled = false,
  isStripeConfigured = false,
  // Development paths are a view of Courses; the entry is for people who cannot open Courses.
  shouldShowLearningPaths = false,
  isPhishingEnabled = false,
  canManageUsers = false,
  isCompetenciesEnabled = false,
  isLeaderboardsEnabled = false,
  isGamificationEnabled = false,
  isForumEnabled = false,
  // Tenants are managed only by the managing tenant's admins, and never in support mode.
  canManageTenants = false,
): NavigationGroups[] => {
  const isAnyContentFeatureEnabled = isQAEnabled || isNewsEnabled || isArticlesEnabled;

  return [
    {
      title: t("navigationSideBar.courses"),
      isExpandable: false,
      testId: NAVIGATION_HANDLES.COURSES_GROUP,
      items: [
        {
          label: t("navigationSideBar.dashboard"),
          path: "dashboard",
          iconName: "Dashboard",
          accessRequirement: {
            anyOf: [PERMISSIONS.DASHBOARD_READ],
          },
          testId: NAVIGATION_HANDLES.DASHBOARD_LINK,
        },
        {
          label: t("navigationSideBar.courses"),
          path: "courses",
          iconName: "Course",
          accessRequirement: COURSES_ENTRY_ACCESS,
          testId: NAVIGATION_HANDLES.COURSES_LINK,
          activePaths: [
            "/course",
            "/development-paths",
            "/admin/courses",
            "/admin/beta-courses",
            "/admin/categories",
            "/admin/development-paths",
          ],
        },
        ...(shouldShowLearningPaths
          ? ([
              {
                label: t("navigationSideBar.learningPaths"),
                path: "development-paths",
                iconName: "Route",
                testId: NAVIGATION_HANDLES.LEARNING_PATHS_LINK,
              },
            ] as NavigationItem[])
          : []),
        ...(isCompetenciesEnabled
          ? ([
              {
                label: t("competencies.title"),
                path: "competencies",
                iconName: "Milestone",
                accessRequirement: routeAccessConfig.competencies,
              },
            ] satisfies NavigationItem[])
          : []),
        {
          label: t("navigationSideBar.aiAssistant"),
          path: "assistant",
          iconName: "Bot",
          accessRequirement: routeAccessConfig.assistant,
          activePaths: ["/admin/ai-conversations"],
        },
        ...(isLeaderboardsEnabled
          ? ([
              {
                label: t("navigationSideBar.leaderboards"),
                path: "leaderboards",
                iconName: "Medal",
                testId: NAVIGATION_HANDLES.LEADERBOARDS_LINK,
              },
            ] satisfies NavigationItem[])
          : []),
        ...(isForumEnabled
          ? ([
              {
                label: t("navigationSideBar.forum"),
                path: "forum",
                iconName: "MessageSquareText",
                testId: NAVIGATION_HANDLES.FORUM_LINK,
              },
            ] satisfies NavigationItem[])
          : []),
      ],
    },
    ...(isAnyContentFeatureEnabled
      ? ([
          {
            title: t("navigationSideBar.content"),
            icon: "Library",
            isExpandable: true,
            testId: NAVIGATION_HANDLES.CONTENT_GROUP,
            restrictedAccessRequirement: {
              anyOf: [
                PERMISSIONS.NEWS_MANAGE,
                PERMISSIONS.NEWS_MANAGE_OWN,
                PERMISSIONS.NEWS_READ_PUBLIC,
                PERMISSIONS.ARTICLE_MANAGE,
                PERMISSIONS.ARTICLE_MANAGE_OWN,
                PERMISSIONS.ARTICLE_READ_PUBLIC,
                PERMISSIONS.QA_MANAGE,
                PERMISSIONS.QA_MANAGE_OWN,
                PERMISSIONS.QA_READ_PUBLIC,
              ],
            },
            items: [
              ...(isNewsEnabled
                ? ([
                    {
                      label: t("navigationSideBar.news"),
                      path: `news`,
                      iconName: "News",
                      testId: NAVIGATION_HANDLES.NEWS_LINK,
                    },
                  ] as NavigationItem[])
                : []),
              ...(isArticlesEnabled
                ? ([
                    {
                      label: t("navigationSideBar.articles"),
                      path: `articles`,
                      iconName: "Articles",
                      testId: NAVIGATION_HANDLES.ARTICLES_LINK,
                    },
                  ] as NavigationItem[])
                : []),
              ...(isQAEnabled
                ? ([
                    {
                      label: t("navigationSideBar.qa"),
                      path: "qa",
                      iconName: "Quiz",
                      testId: NAVIGATION_HANDLES.QA_LINK,
                    },
                  ] as NavigationItem[])
                : []),
            ],
          },
        ] satisfies NavigationGroups[])
      : []),
    {
      title: t("navigationSideBar.manage"),
      icon: "Manage",
      isExpandable: true,
      testId: NAVIGATION_HANDLES.MANAGE_TOGGLE,
      // Each item carries its route's requirement; the section shows when any item is visible.
      items: [
        {
          label: t("navigationSideBar.usersAndGroups"),
          path: canManageUsers ? "admin/users" : "admin/groups",
          iconName: "Users",
          testId: NAVIGATION_HANDLES.USERS_LINK,
          accessRequirement: { anyOf: [PERMISSIONS.USER_MANAGE, PERMISSIONS.GROUP_MANAGE] },
          activePaths: ["/admin/users", "/admin/groups"],
        },
        {
          label: t("navigationSideBar.reports"),
          path: "reports",
          iconName: "FileChartColumnIncreasing",
          accessRequirement: routeAccessConfig.reports,
        },
        {
          label: t("automations.title"),
          path: "admin/automations",
          iconName: "Workflow",
          testId: NAVIGATION_HANDLES.AUTOMATIONS_LINK,
          accessRequirement: routeAccessConfig["admin/automations"],
        },
        ...(isPhishingEnabled
          ? ([
              {
                label: t("phishing.title"),
                path: "phishing",
                iconName: "ShieldCheck",
                accessRequirement: routeAccessConfig.phishing,
              },
            ] satisfies NavigationItem[])
          : []),
        ...(isStripeConfigured
          ? [
              {
                label: t("navigationSideBar.promotionCodes", "Promotion Codes"),
                path: "admin/promotion-codes",
                iconName: "HandCoins",
                testId: NAVIGATION_HANDLES.PROMOTION_CODES_LINK,
                accessRequirement: routeAccessConfig["admin/promotion-codes"],
              } as NavigationItem,
            ]
          : []),
        ...(canManageTenants
          ? ([
              {
                label: t("navigationSideBar.tenants", "Tenants"),
                path: "super-admin/tenants",
                iconName: "Building",
                testId: NAVIGATION_HANDLES.TENANTS_LINK,
                accessRequirement: routeAccessConfig["super-admin/*"],
              },
            ] satisfies NavigationItem[])
          : []),
      ],
    },
    {
      title: t("navigationSideBar.oversight"),
      icon: "Timeline",
      isExpandable: true,
      testId: NAVIGATION_HANDLES.OVERSIGHT_TOGGLE,
      // Each item carries its route's requirement; the section shows when any item is visible.
      items: [
        {
          label: t("quizGrading.title"),
          path: "quiz-grading",
          iconName: "ClipboardCheck",
          testId: NAVIGATION_HANDLES.QUIZ_GRADING_LINK,
          accessRequirement: routeAccessConfig["quiz-grading"],
        },
        ...(isGamificationEnabled
          ? ([
              {
                label: t("navigationSideBar.gamification"),
                path: "admin/gamification",
                iconName: "Trophy",
                testId: NAVIGATION_HANDLES.GAMIFICATION_LINK,
                accessRequirement: routeAccessConfig["admin/gamification"],
              },
            ] satisfies NavigationItem[])
          : []),
        {
          label: t("navigationSideBar.activityLogs"),
          path: "admin/activity-logs",
          iconName: "Timeline",
          testId: NAVIGATION_HANDLES.ACTIVITY_LOGS_LINK,
          accessRequirement: routeAccessConfig["admin/activity-logs"],
        },
      ],
    },
  ];
};

/**
 * Finds matching route access requirements for a given path by checking different types of routes in order:
 * 1. Exact matches (e.g., "courses/new" matches "courses/new")
 * 2. Parameter routes (e.g., "profile/123" matches "profile/:id")
 * 3. Wildcard routes (e.g., "profile/123/settings" matches "profile/*")
 *
 * @param path - The actual URL path to match (e.g., "profile/123")
 * @returns PermissionRequirement | undefined - Requirement that can access this path, or undefined if no match
 *
 * @example
 * // Exact match
 * findMatchingRoute("courses/new") // matches "courses/new" in config
 *
 * // Parameter match
 * findMatchingRoute("profile/123") // matches "profile/:id" in config
 * findMatchingRoute("course/456/lesson/789") // matches "course/:courseId/lesson/:lessonId"
 *
 * // Wildcard match
 * findMatchingRoute("profile/123/settings") // matches "profile/*"
 *
 * How matching works:
 * 1. First, tries to find an exact match in routeAccessConfig
 * 2. If no exact match, looks for parameter routes (:id)
 *    - Splits both paths into segments
 *    - Segments with ":" are treated as valid matches for any value
 *    - All other segments must match exactly
 * 3. If still no match, checks wildcard routes (*)
 *    - Matches if path starts with the part before "*"
 */
export const findMatchingRoute = (path: string) => {
  if (routeAccessConfig[path]) {
    return routeAccessConfig[path];
  }

  const paramRoutes = Object.entries(routeAccessConfig).filter(
    ([route]) => route.includes(":") && !route.includes("*"),
  );

  for (const [route, requirement] of paramRoutes) {
    const routeParts = route.split("/");
    const pathParts = path.split("/");

    if (routeParts.length !== pathParts.length) continue;

    const matches = routeParts.every((part, index) => {
      if (part.startsWith(":")) return true;
      return part === pathParts[index];
    });

    if (matches) return requirement;
  }

  const wildcardRoutes = Object.entries(routeAccessConfig).filter(([route]) => route.includes("*"));

  for (const [route, requirement] of wildcardRoutes) {
    const routeWithoutWildcard = route.replace("/*", "");
    if (path.startsWith(routeWithoutWildcard)) {
      return requirement;
    }
  }

  return undefined;
};

const mapMenuItemsWithRolesAndLink = (items: NavigationItem[]) => {
  return items.map((item) => {
    const accessRequirement = item.accessRequirement ?? findMatchingRoute(item.path);

    return {
      ...item,
      link: `/${item.path}`,
      accessRequirement,
    };
  });
};

export const mapNavigationItems = (groups: NavigationGroups[]) => {
  return groups.map((group) => {
    return {
      ...group,
      items: mapMenuItemsWithRolesAndLink(group.items),
    };
  });
};
