import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { SetStateAction } from "react";

interface INavigationStore {
  // Menu sections start open, so only the ones the person closed are remembered.
  collapsedSections: string[];
  setCollapsedSections: (sections: string[]) => void;
  expandedMenus: string[];
  setExpandedMenus: (menus: string[]) => void;
  isSidebarCollapsed: boolean;
  setIsSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebarCollapsed: () => void;
  // The menu shows icons only while the AI panel is open, without changing the saved preference.
  menuYields: boolean;
  setMenuYields: (yields: boolean) => void;
  // Below 2xl the menu toggle lives in the top bar and the menu in the sidebar; not persisted.
  isMobileNavOpen: boolean;
  setIsMobileNavOpen: (open: SetStateAction<boolean>) => void;
}

export const useNavigationStore = create<INavigationStore>()(
  persist(
    (set) => ({
      collapsedSections: [],
      setCollapsedSections: (sections) => set({ collapsedSections: sections }),
      expandedMenus: [],
      setExpandedMenus: (menus) => set({ expandedMenus: menus }),
      isSidebarCollapsed: false,
      setIsSidebarCollapsed: (collapsed) => set({ isSidebarCollapsed: collapsed }),
      toggleSidebarCollapsed: () =>
        set((state) =>
          state.menuYields
            ? { menuYields: false, isSidebarCollapsed: false }
            : { isSidebarCollapsed: !state.isSidebarCollapsed },
        ),
      menuYields: false,
      setMenuYields: (yields) => set({ menuYields: yields }),
      isMobileNavOpen: false,
      setIsMobileNavOpen: (open) =>
        set((state) => ({
          isMobileNavOpen: typeof open === "function" ? open(state.isMobileNavOpen) : open,
        })),
    }),
    {
      name: "navigation-storage",
      partialize: (state) => ({
        collapsedSections: state.collapsedSections,
        expandedMenus: state.expandedMenus,
        isSidebarCollapsed: state.isSidebarCollapsed,
      }),
    },
  ),
);
