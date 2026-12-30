import { User, Users } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useGroupsTotal } from "~/api/queries/admin/useGroupsTotal";
import { useUsersTotal } from "~/api/queries/admin/useUsersTotal";
import { matchesRequirement } from "~/common/permissions/permission.utils";
import { ViewSwitch, type ViewSwitchOption } from "~/components/ViewSwitch/ViewSwitch";
import { routeAccessConfig } from "~/config/routeAccessConfig";
import { usePermissions } from "~/hooks/usePermissions";

import { PEOPLE_VIEW_SWITCH_HANDLES } from "../../../../../e2e/data/users/handles";

type PeopleView = "users" | "groups";

type PeopleViewSwitchProps = { active: PeopleView };

/** Switches between users and groups, which share one entry in the menu. */
export function PeopleViewSwitch({ active }: PeopleViewSwitchProps) {
  const { t } = useTranslation();
  const { permissions } = usePermissions();

  const canManageUsers = matchesRequirement(permissions, routeAccessConfig["admin/users/*"]);
  const canManageGroups = matchesRequirement(permissions, routeAccessConfig["admin/groups/*"]);
  const canSwitch = canManageUsers && canManageGroups;

  const { data: usersCount } = useUsersTotal({ enabled: canSwitch });
  const { data: groupsCount } = useGroupsTotal({ enabled: canSwitch });

  if (!canSwitch) return null;

  const options: ViewSwitchOption<PeopleView>[] = [
    {
      view: "users",
      path: "/admin/users",
      label: t("navigationSideBar.users"),
      Icon: User,
      count: usersCount,
      testId: PEOPLE_VIEW_SWITCH_HANDLES.option("users"),
    },
    {
      view: "groups",
      path: "/admin/groups",
      label: t("navigationSideBar.groups"),
      Icon: Users,
      count: groupsCount,
      testId: PEOPLE_VIEW_SWITCH_HANDLES.option("groups"),
    },
  ];

  return (
    <ViewSwitch
      label={t("navigationSideBar.usersAndGroups")}
      active={active}
      options={options}
      transitionName="people-view-switch"
      testId={PEOPLE_VIEW_SWITCH_HANDLES.SWITCH}
    />
  );
}
