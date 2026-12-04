import { create } from "zustand";

import type { TopBarBreadcrumb } from "./TopBar.types";

type BreadcrumbsState = {
  breadcrumbs: TopBarBreadcrumb[];
  setBreadcrumbs: (breadcrumbs: TopBarBreadcrumb[]) => void;
  /** Clears only the crumbs this caller set, so a page leaving late can't wipe the next page's crumbs. */
  clearBreadcrumbs: (breadcrumbs: TopBarBreadcrumb[]) => void;
};

// Pages register their breadcrumbs through PageWrapper; the top bar in the layout reads them.
export const useBreadcrumbsStore = create<BreadcrumbsState>((set, get) => ({
  breadcrumbs: [],
  setBreadcrumbs: (breadcrumbs) => set({ breadcrumbs }),
  clearBreadcrumbs: (breadcrumbs) => {
    if (get().breadcrumbs === breadcrumbs) set({ breadcrumbs: [] });
  },
}));
