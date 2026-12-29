import { create } from "zustand";

import type { TopBarBackHeader, TopBarBreadcrumb } from "./TopBar.types";

type BreadcrumbsState = {
  breadcrumbs: TopBarBreadcrumb[];
  setBreadcrumbs: (breadcrumbs: TopBarBreadcrumb[]) => void;
  /** Clears only the crumbs this caller set, so a page leaving late can't wipe the next page's crumbs. */
  clearBreadcrumbs: (breadcrumbs: TopBarBreadcrumb[]) => void;
  /** When set, the top bar shows this back header instead of the breadcrumbs. */
  backHeader: TopBarBackHeader | null;
  setBackHeader: (backHeader: TopBarBackHeader) => void;
  /** Clears only the back header this caller set, like clearBreadcrumbs. */
  clearBackHeader: (backHeader: TopBarBackHeader) => void;
};

// Pages register their breadcrumbs through PageWrapper; the top bar in the layout reads them.
export const useBreadcrumbsStore = create<BreadcrumbsState>((set, get) => ({
  breadcrumbs: [],
  setBreadcrumbs: (breadcrumbs) => set({ breadcrumbs }),
  clearBreadcrumbs: (breadcrumbs) => {
    if (get().breadcrumbs === breadcrumbs) set({ breadcrumbs: [] });
  },
  backHeader: null,
  setBackHeader: (backHeader) => set({ backHeader }),
  clearBackHeader: (backHeader) => {
    if (get().backHeader === backHeader) set({ backHeader: null });
  },
}));
