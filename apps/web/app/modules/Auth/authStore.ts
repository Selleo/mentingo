import { create } from "zustand";
import { persist } from "zustand/middleware";

import { useCurrentUserStore } from "~/modules/common/store/useCurrentUserStore";
import { clearEditingRecovery } from "~/modules/Editing/recovery";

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

/** Clear local identity without issuing an auth request. */
export const clearLocalSession = () => {
  void clearEditingRecovery();
  useAuthStore.setState({ isLoggedIn: false });
  useCurrentUserStore.setState({ currentUser: undefined });
};
