import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { createSelectColumn, useRowRangeSelection } from "~/components/DataTable";

import { GROUPS_PAGE_HANDLES } from "../../../../../e2e/data/groups/handles";

import { GroupCards } from "./GroupCards";

import type { GroupRow } from "../groups.columns";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { count?: number }) => `${key}:${options?.count ?? ""}`,
  }),
}));

const group = {
  id: "group-1",
  name: "Sales",
  characteristic: "Field sales team",
  users: [{ id: "user-1", firstName: "Ola", lastName: "Nowak", profilePictureUrl: null }],
} as GroupRow;

function Harness({ groups, onOpen }: { groups: GroupRow[]; onOpen: (id: string) => void }) {
  const rowRangeSelection = useRowRangeSelection();
  const columns = [
    createSelectColumn<GroupRow>({
      rowRangeSelection,
      getCheckboxTestId: ({ id }) => GROUPS_PAGE_HANDLES.rowCheckbox(id),
      selectAllTestId: GROUPS_PAGE_HANDLES.SELECT_ALL_CHECKBOX,
      selectAllLabel: "all",
      selectRowLabel: "row",
    }),
  ];
  const table = useReactTable({ data: groups, columns, getCoreRowModel: getCoreRowModel() });

  return (
    <GroupCards table={table} isRefreshing={false} onOpen={onOpen} emptyState={<p>No groups</p>} />
  );
}

describe("GroupCards", () => {
  it("shows the group with its members and opens it by mouse or keyboard", async () => {
    const onOpen = vi.fn();
    render(<Harness groups={[group]} onOpen={onOpen} />);
    const card = screen.getByTestId(GROUPS_PAGE_HANDLES.row(group.id));

    expect(card).toHaveTextContent("adminGroupsView.memberCount:1");
    await userEvent.click(card);
    card.focus();
    await userEvent.keyboard("{Enter}");

    expect(onOpen.mock.calls).toEqual([[group.id], [group.id]]);
  });

  it("does not open the group when its checkbox is used", async () => {
    const onOpen = vi.fn();
    render(<Harness groups={[group]} onOpen={onOpen} />);
    await userEvent.click(screen.getByTestId(GROUPS_PAGE_HANDLES.rowCheckbox(group.id)));

    expect(onOpen).not.toHaveBeenCalled();
  });

  it("selects the group on a near miss and leaves deleted members out of the count", async () => {
    const onOpen = vi.fn();
    const deletedMember = { ...group.users?.[0], id: "user-2", deletedAt: "2026-01-01" };
    const groupWithDeletedMember = {
      ...group,
      users: [...(group.users ?? []), deletedMember],
    } as GroupRow;
    render(<Harness groups={[groupWithDeletedMember]} onOpen={onOpen} />);
    const card = screen.getByTestId(GROUPS_PAGE_HANDLES.row(group.id));
    expect(card).toHaveTextContent("adminGroupsView.memberCount:1");

    const [selectCell] = within(card).getAllByRole("cell");
    await userEvent.click(selectCell);

    expect(card).toHaveAttribute("data-state", "selected");
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("shows the empty state without groups", () => {
    render(<Harness groups={[]} onOpen={vi.fn()} />);

    expect(screen.getByText("No groups")).toBeInTheDocument();
  });
});
