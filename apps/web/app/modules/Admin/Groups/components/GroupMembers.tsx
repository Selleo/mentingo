import { useNavigate } from "@remix-run/react";
import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { useRoles } from "~/api/queries/admin/useRoles";
import { useAllUsers } from "~/api/queries/useUsers";
import { PersonCell } from "~/components/PersonCell/PersonCell";
import { StatusBadge } from "~/components/ui/status-badge";
import { getRoleLabel } from "~/modules/Admin/Users/utils/getRoleLabel";
import { ReportDataTable } from "~/modules/Reports/components/ReportDataTable";

import { GROUP_PAGE_HANDLES } from "../../../../../e2e/data/groups/handles";

import type { ColumnDef } from "@tanstack/react-table";
import type { TFunction } from "i18next";
import type { GetUsersResponse } from "~/api/generated-api";
import type { RoleOption } from "~/api/queries/admin/useRoles";
import type { ItemsPerPageOption } from "~/components/Pagination/Pagination";

type GroupMember = GetUsersResponse["data"][number];

const NO_ROLES: RoleOption[] = [];

type GroupMembersProps = { groupId: string; groupName: string };

const getMemberColumns = (t: TFunction, roles: RoleOption[]): ColumnDef<GroupMember>[] => [
  {
    id: "person",
    header: t("adminGroupsView.members"),
    cell: ({ row: { original: member } }) => (
      <PersonCell
        name={`${member.firstName} ${member.lastName}`}
        email={member.email}
        profilePictureUrl={member.profilePictureUrl}
      />
    ),
  },
  {
    id: "roles",
    header: t("adminUsersView.dropdown.roles"),
    cell: ({ row: { original: member } }) =>
      member.roleSlugs.map((roleSlug) => getRoleLabel(roleSlug, t, roles)).join(", "),
  },
  {
    id: "status",
    header: t("adminUsersView.field.status"),
    cell: ({ row: { original: member } }) => (
      <StatusBadge variant={member.archived ? "neutral" : "progress"} hasDot>
        {member.archived ? t("common.other.archived") : t("common.other.active")}
      </StatusBadge>
    ),
  },
];

/** People in the group; a row opens the person. Needs access to users. */
export function GroupMembers({ groupId, groupName }: GroupMembersProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<ItemsPerPageOption>(10);
  const { data: members, isFetching } = useAllUsers({
    groups: [{ value: groupId, label: groupName }],
    page,
    perPage,
  });
  const { data: roles = NO_ROLES } = useRoles();
  const columns = useMemo(() => getMemberColumns(t, roles), [t, roles]);
  const table = useReactTable({
    data: members?.data ?? [],
    columns,
    getRowId: (member) => member.id,
    getCoreRowModel: getCoreRowModel(),
    enableSorting: false,
  });

  if (!members) return null;

  return (
    <section className="flex flex-col gap-mds-12" data-testid={GROUP_PAGE_HANDLES.MEMBERS}>
      <h2 className="text-base font-bold text-mds-text">{t("adminGroupsView.members")}</h2>
      <ReportDataTable
        table={table}
        ariaLabel={t("adminGroupsView.members")}
        isFetching={isFetching}
        emptyTitle={t("adminGroupsView.membersEmpty")}
        onRowClick={({ original: member }) => navigate(`/admin/users/${member.id}`)}
        pagination={{
          totalItems: members.pagination.totalItems,
          itemsPerPage: perPage,
          currentPage: page,
          onPageChange: setPage,
          onItemsPerPageChange: (itemsPerPage) => {
            setPerPage(Number(itemsPerPage) as ItemsPerPageOption);
            setPage(1);
          },
        }}
      />
    </section>
  );
}
