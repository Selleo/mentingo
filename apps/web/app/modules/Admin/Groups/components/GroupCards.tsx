import { flexRender } from "@tanstack/react-table";
import { UsersRound } from "lucide-react";
import { useTranslation } from "react-i18next";

import { AvatarStack } from "~/components/AvatarStack/AvatarStack";
import { SELECT_COLUMN_ID } from "~/components/DataTable";
import { cn } from "~/lib/utils";

import { GROUPS_PAGE_HANDLES } from "../../../../../e2e/data/groups/handles";

import { DirectorySyncedGroupBadge } from "./DirectorySyncedGroupBadge";

import type { GroupRow } from "../groups.columns";
import type { Table } from "@tanstack/react-table";
import type { ReactNode } from "react";

type GroupCardsProps = {
  table: Table<GroupRow>;
  isRefreshing: boolean;
  onOpen: (groupId: string) => void;
  emptyState: ReactNode;
};

/** Groups as cards. Keeps table roles, sorting and row selection, so it reads as the same list. */
export function GroupCards({ table, isRefreshing, onOpen, emptyState }: GroupCardsProps) {
  const { t } = useTranslation();
  const rows = table.getRowModel().rows;

  if (!rows.length) return emptyState;

  return (
    <div
      role="table"
      aria-busy={isRefreshing}
      data-testid={GROUPS_PAGE_HANDLES.TABLE}
      className={cn("flex flex-col gap-mds-12 transition-opacity", { "opacity-60": isRefreshing })}
    >
      <div role="rowgroup">
        {table.getHeaderGroups().map((headerGroup) => (
          <div
            key={headerGroup.id}
            role="row"
            className="flex items-center gap-mds-16 font-mds-display text-xs font-semibold uppercase tracking-[var(--mds-text-label-tracking)] text-mds-text-muted"
          >
            {headerGroup.headers.map((header) => (
              <div key={header.id} role="columnheader">
                {flexRender(header.column.columnDef.header, header.getContext())}
              </div>
            ))}
            <div role="columnheader" className="sr-only">
              {t("adminGroupsView.members")}
            </div>
          </div>
        ))}
      </div>

      <div
        role="rowgroup"
        data-testid={GROUPS_PAGE_HANDLES.TABLE_BODY}
        className="grid grid-cols-1 gap-mds-16 md:grid-cols-2 xl:grid-cols-3"
      >
        {rows.map((row) => {
          const { id, name, characteristic, users = [], isDirectoryManaged } = row.original;
          // Deleted accounts keep their membership in the list response.
          const members = users.filter(({ deletedAt }) => !deletedAt);
          const selectCell = row
            .getVisibleCells()
            .find((cell) => cell.column.id === SELECT_COLUMN_ID);

          return (
            <div
              key={row.id}
              role="row"
              tabIndex={0}
              data-testid={GROUPS_PAGE_HANDLES.row(id)}
              data-state={row.getIsSelected() ? "selected" : undefined}
              onClick={({ target }) => {
                if (!(target instanceof Element) || !target.closest("[data-select-cell]")) {
                  onOpen(id);
                  return;
                }
                // A near miss beside the checkbox selects the group instead of leaving the page.
                if (!target.closest("[role=checkbox]")) row.toggleSelected();
              }}
              onKeyDown={(event) => {
                if (event.target === event.currentTarget && event.key === "Enter") onOpen(id);
              }}
              className={cn(
                "relative flex min-h-44 cursor-pointer flex-col gap-mds-12 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24 transition-colors duration-mds-control hover:border-primary-300",
                "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]",
                { "border-primary-700 hover:border-primary-700": row.getIsSelected() },
              )}
            >
              {selectCell && (
                <div
                  role="cell"
                  data-select-cell
                  className="absolute right-0 top-0 cursor-default p-mds-24"
                >
                  {flexRender(selectCell.column.columnDef.cell, selectCell.getContext())}
                </div>
              )}
              <div role="cell" className="flex flex-wrap items-center gap-mds-8 pr-mds-40">
                <h2 className="min-w-0 break-words font-mds-display text-lg font-semibold leading-snug text-mds-text">
                  {name}
                </h2>
                {isDirectoryManaged && <DirectorySyncedGroupBadge />}
              </div>
              <p role="cell" className="line-clamp-2 text-sm text-mds-text-muted">
                {characteristic}
              </p>
              <div role="cell" className="mt-auto flex items-center justify-between gap-mds-12">
                <AvatarStack
                  people={members.map((user) => ({
                    id: user.id,
                    // The list returns storage keys, not image URLs, so members show initials.
                    name: `${user.firstName} ${user.lastName}`,
                  }))}
                />
                <span className="ml-auto inline-flex items-center gap-mds-4 text-sm text-mds-text-muted">
                  <UsersRound className="size-4" aria-hidden />
                  {t("adminGroupsView.memberCount", { count: members.length })}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
