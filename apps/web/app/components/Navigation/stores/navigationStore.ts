import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { SetStateAction } from "react";

interface INavigationStore {
  expandedMenus: string[];
  setExpandedMenus: (menus: string[]) => void;
  isSidebarCollapsed: boolean;
  setIsSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebarCollapsed: () => void;
  // Below 2xl the menu toggle lives in the top bar and the menu in the sidebar; not persisted.
  isMobileNavOpen: boolean;
  setIsMobileNavOpen: (open: SetStateAction<boolean>) => void;
}

export const useNavigationStore = create<INavigationStore>()(
  persist(
    (set) => ({
      expandedMenus: [],
      setExpandedMenus: (menus) => set({ expandedMenus: menus }),
      isSidebarCollapsed: false,
      setIsSidebarCollapsed: (collapsed) => set({ isSidebarCollapsed: collapsed }),
      toggleSidebarCollapsed: () =>
        set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),
      isMobileNavOpen: false,
      setIsMobileNavOpen: (open) =>
        set((state) => ({
          isMobileNavOpen: typeof open === "function" ? open(state.isMobileNavOpen) : open,
        })),
    }),
    {
      name: "navigation-storage",
      partialize: (state) => ({
        expandedMenus: state.expandedMenus,
        isSidebarCollapsed: state.isSidebarCollapsed,
      }),
    },
  ),
);
