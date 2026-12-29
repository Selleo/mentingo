import { Pagination } from "~/components/Pagination/Pagination";

import type { ComponentProps } from "react";

type DataTablePaginationProps = Omit<ComponentProps<typeof Pagination>, "className">;

/** Pagination footer under a table; hidden when the list is empty. */
export function DataTablePagination(props: DataTablePaginationProps) {
  if (!props.totalItems) return null;

  return <Pagination className="px-0 pt-mds-12" {...props} />;
}
