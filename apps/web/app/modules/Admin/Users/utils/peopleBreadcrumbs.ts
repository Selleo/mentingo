import type { TFunction } from "i18next";
import type { TopBarBreadcrumb } from "~/components/TopBar/TopBar.types";

/** Users and groups share one menu entry, so their pages start with the same breadcrumb. */
export const getPeopleBreadcrumbs = (
  t: TFunction,
  view: "users" | "groups",
): TopBarBreadcrumb[] => [
  { title: t("navigationSideBar.usersAndGroups"), href: `/admin/${view}` },
  { title: t(`navigationSideBar.${view}`), href: `/admin/${view}` },
];
