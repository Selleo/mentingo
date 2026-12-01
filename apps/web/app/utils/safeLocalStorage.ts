import type { StateStorage } from "zustand/middleware";

// Private windows or blocked site data make storage throw; the choice then lasts only for this visit.
export const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
    } catch {
      // Keep the in-memory state only.
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
    } catch {
      // Nothing stored to remove.
    }
  },
};
