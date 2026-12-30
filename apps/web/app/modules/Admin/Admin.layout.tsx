import { type MetaFunction, Outlet, useLocation, useNavigate } from "@remix-run/react";
import { PERMISSIONS, type PermissionKey } from "@repo/shared";
import { Suspense, useLayoutEffect } from "react";
import { match } from "ts-pattern";

import { hasAnyPermission } from "~/common/permissions/permission.utils";
import { TopBar } from "~/components/TopBar/TopBar";
import { RequireAuthenticatedUser } from "~/Guards/RequireAuthenticatedUser";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";
import { setPageTitle } from "~/utils/setPageTitle";

import Loader from "../common/Loader/Loader";

import type { PropsWithChildren } from "react";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.admin");

const AdminGuard = ({ children }: PropsWithChildren) => {
  const { permissions } = usePermissions();
  const navigate = useNavigate();

  const isAllowed = canAccessAdminLayout(permissions);

  useLayoutEffect(() => {
    if (!isAllowed) {
      navigate("/");
    }
  }, [isAllowed, navigate]);

  if (!isAllowed) return null;

  return <>{children}</>;
};

const ADMIN_LAYOUT_PERMISSIONS: PermissionKey[] = [
  PERMISSIONS.EMAIL_TEMPLATE_MANAGE,
  PERMISSIONS.AUTOMATION_MANAGE,
  PERMISSIONS.AUTOMATION_LOG_READ,
  PERMISSIONS.AI_THREAD_READ,
  PERMISSIONS.USER_MANAGE,
  PERMISSIONS.COURSE_CREATE,
  PERMISSIONS.COURSE_UPDATE_OWN,
  PERMISSIONS.LEARNING_PATH_CREATE,
  PERMISSIONS.LEARNING_PATH_UPDATE,
  PERMISSIONS.LEARNING_PATH_UPDATE_OWN,
  PERMISSIONS.LEARNING_PATH_COURSE_UPDATE,
  PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN,
  PERMISSIONS.LEARNING_PATH_DELETE,
  PERMISSIONS.LEARNING_PATH_ENROLLMENT,
  PERMISSIONS.LEARNING_PATH_EXPORT,
];

export const canAccessAdminLayout = (permissions: PermissionKey[]) =>
  hasAnyPermission(permissions, ADMIN_LAYOUT_PERMISSIONS);

export const shouldHideTopbarAndSidebar = (pathname: string) =>
  match(pathname)
    .with("/admin/beta-courses/new", () => true)
    .with("/admin/beta-courses/new/standard", () => true)
    .with("/admin/beta-courses/new/standard/ai", () => true)
    .with("/admin/beta-courses/new/ai", () => true)
    .with("/admin/courses/new-scorm", () => true)
    .with("/admin/courses/import-package", () => true)
    .when(
      (path) => /^\/admin\/automations\/[^/]+\/?$/.test(path),
      () => true,
    )
    .otherwise(() => false);

const AdminLayout = () => {
  const { pathname } = useLocation();
  const isFullScreen = shouldHideTopbarAndSidebar(pathname);

  return (
    <main
      className={cn("max-h-dvh flex-1 overflow-y-auto bg-mds-bg-page", {
        "bg-white p-0": isFullScreen,
      })}
    >
      {!isFullScreen && <TopBar />}
      <Suspense fallback={<Loader />}>
        <RequireAuthenticatedUser>
          <AdminGuard>
            <Outlet />
          </AdminGuard>
        </RequireAuthenticatedUser>
      </Suspense>
    </main>
  );
};

export default AdminLayout;
