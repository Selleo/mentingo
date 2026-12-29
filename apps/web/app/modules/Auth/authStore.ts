import { create } from "zustand";
import { persist } from "zustand/middleware";

import { useCurrentUserStore } from "~/modules/common/store/useCurrentUserStore";

type AuthStore = {
  isLoggedIn: boolean;
  setLoggedIn: (value: boolean) => void;
};

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      isLoggedIn: false,
      setLoggedIn: (value) => set({ isLoggedIn: value }),
    }),
    {
      name: "auth-storage",
    },
  ),
);

/** Clear local identity without issuing an auth request. An expired session keeps unsaved lessons. */
export const clearLocalSession = () => {
  useAuthStore.setState({ isLoggedIn: false });
  useCurrentUserStore.setState({ currentUser: undefined });
};
