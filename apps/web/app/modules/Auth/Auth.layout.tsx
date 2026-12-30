import { Outlet } from "@remix-run/react";

import { useCurrentUserSessionSuspense } from "~/api/queries/useCurrentUserSessionSuspense";
import { MFAGuard } from "~/Guards/MFAGuard";
import { useSyncUserAfterLogin } from "~/modules/Dashboard/hooks/useSyncUserAfterLogin";

import { AuthVisualPanel } from "./components/AuthVisualPanel";

export default function AuthLayout() {
  const { data: user } = useCurrentUserSessionSuspense();
  useSyncUserAfterLogin(user);

  return (
    <main className="min-h-screen w-full lg:grid lg:grid-cols-2">
      <div className="flex min-h-screen items-center justify-center">
        <MFAGuard mode="auth">
          <Outlet />
        </MFAGuard>
      </div>
      <AuthVisualPanel />
    </main>
  );
}
