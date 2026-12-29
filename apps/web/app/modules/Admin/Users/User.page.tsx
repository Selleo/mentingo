import { useParams } from "@remix-run/react";
import { PERMISSIONS, SYSTEM_ROLE_PERMISSIONS, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { startCase } from "lodash-es";
import { Info, KeyRound } from "lucide-react";
import { useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useAdminUpdateUser } from "~/api/mutations/admin/useAdminUpdateUser";
import { useBulkSendPasswordEmails } from "~/api/mutations/admin/useBulkSendPasswordEmails";
import { userQueryOptions, useUserById } from "~/api/queries/admin/useUserById";
import { ENROLLED_USERS_QUERY_KEY } from "~/api/queries/admin/useUsersEnrolled";
import { queryClient } from "~/api/queryClient";
import { PageWrapper } from "~/components/PageWrapper";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { StatusBadge } from "~/components/ui/status-badge";
import { tabNavListClassName, tabNavTriggerClassName } from "~/components/ui/tab-nav";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { UserAvatar } from "~/components/UserProfile/UserAvatar";
import { usePermissions } from "~/hooks/usePermissions";
import { PermissionsMatrix } from "~/modules/Admin/Users/components/PermissionsMatrix";
import { getPeopleBreadcrumbs } from "~/modules/Admin/Users/utils/peopleBreadcrumbs";
import { buildPermissionsUnionForRoleSlugs } from "~/modules/Admin/Users/utils/permissionsMatrix";
import Loader from "~/modules/common/Loader/Loader";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { LearningCourses } from "~/modules/Reports/components/LearningCourses";
import { LearningKpis } from "~/modules/Reports/components/LearningKpis";
import { setPageTitle } from "~/utils/setPageTitle";

import { USER_PAGE_HANDLES } from "../../../../e2e/data/users/handles";

import { UserCertificates } from "./components/UserCertificates";
import { UserInfo } from "./components/UserInfo";

import type { MetaFunction } from "@remix-run/react";
import type { PermissionKey } from "@repo/shared";
import type { UpdateUserBody } from "~/api/generated-api";
import type { LearningScope } from "~/modules/Reports/hooks/useLearningOverview";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.userDetails");

const displayedFields: Array<keyof UpdateUserBody> = [
  "firstName",
  "lastName",
  "email",
  "roleSlugs",
  "groups",
  "archived",
];

const User = () => {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const { hasAccess: canReadReports } = usePermissions({
    required: [PERMISSIONS.REPORT_READ, PERMISSIONS.MANAGED_GROUP_RESULTS_READ],
  });
  const { hasAccess: canReadCertificates } = usePermissions({
    required: PERMISSIONS.CERTIFICATE_READ,
  });

  if (!id) throw new Error(t("adminUserView.error.userNotFound"));

  const { data: user, isLoading } = useUserById(id, language);
  const { mutateAsync: updateUser } = useAdminUpdateUser();
  const { mutateAsync: sendPasswordEmail, isPending: isSendingPasswordEmail } =
    useBulkSendPasswordEmails();

  const {
    control,
    handleSubmit,
    formState: { isDirty },
  } = useForm<UpdateUserBody>();

  const permissionsOrder = useMemo(() => Object.values(PERMISSIONS) as PermissionKey[], []);

  const getFieldLabel = (field: keyof UpdateUserBody) => {
    if (field === "archived") return t("adminUserView.field.status");
    if (field === "roleSlugs") return t("adminUsersView.dropdown.roles");
    return startCase(t(`adminUserView.field.${field}`));
  };

  const userRoleSlugs = useMemo(() => user?.roleSlugs ?? [], [user]);

  const selectedRoleSlugs = useWatch({
    control,
    name: "roleSlugs",
  });

  const showManagedGroups = (selectedRoleSlugs ?? userRoleSlugs).includes(
    SYSTEM_ROLE_SLUGS.GROUP_MANAGER,
  );

  const userPermissionsUnion = useMemo(
    () =>
      buildPermissionsUnionForRoleSlugs({
        roleSlugs: userRoleSlugs,
        permissionsByRoleSlug: SYSTEM_ROLE_PERMISSIONS,
        permissionsOrder,
      }),
    [permissionsOrder, userRoleSlugs],
  );

  const permissionsRole = useMemo(
    () => [
      {
        slug: "effective",
        label: t("adminUserView.permissions.effective"),
        permissions: userPermissionsUnion,
      },
    ],
    [t, userPermissionsUnion],
  );

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader />
      </div>
    );
  }

  if (!user) throw new Error(t("adminUserView.error.userNotFound"));

  const onSubmit = (data: UpdateUserBody) => {
    updateUser({ data, userId: id }).then(() => {
      queryClient.invalidateQueries(userQueryOptions(id, language));
      queryClient.invalidateQueries({ queryKey: [ENROLLED_USERS_QUERY_KEY], exact: false });
    });
  };

  const handleSendPasswordEmail = () => {
    sendPasswordEmail({ userIds: [id] });
  };

  const userName = `${user.firstName} ${user.lastName}`;
  const breadcrumbs = [
    ...getPeopleBreadcrumbs(t, "users"),
    { title: userName, href: `/admin/users/${id}` },
  ];

  const learningScope: LearningScope = { type: "learner", id, label: userName };

  return (
    <PageWrapper breadcrumbs={breadcrumbs}>
      <div className="flex flex-col gap-6" data-testid={USER_PAGE_HANDLES.PAGE}>
        <header className="flex flex-wrap items-center gap-mds-24 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24">
          <UserAvatar
            userName={userName}
            profilePictureUrl={user.profilePictureUrl}
            className="size-20 text-2xl"
          />
          <div className="flex min-w-0 flex-col items-start gap-mds-8">
            <h1 className="h4 text-mds-text">{userName}</h1>
            <p className="body-sm max-w-full truncate text-mds-text-muted">{user.email}</p>
            <StatusBadge
              data-testid={USER_PAGE_HANDLES.STATUS_BADGE}
              data-status={user.archived ? "archived" : "active"}
              variant={user.archived ? "neutral" : "progress"}
              hasDot
            >
              {user.archived ? t("common.other.archived") : t("common.other.active")}
            </StatusBadge>
          </div>
          <Button
            data-testid={USER_PAGE_HANDLES.PASSWORD_EMAIL_BUTTON}
            type="button"
            variant="outline"
            className="gap-2 md:ml-auto"
            onClick={handleSendPasswordEmail}
            disabled={isSendingPasswordEmail}
          >
            <KeyRound className="size-4 shrink-0" />
            {t("adminUserView.button.passwordEmail")}
          </Button>
        </header>
        <LearningKpis scope={learningScope} />
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-mds-24 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <Tabs defaultValue={canReadReports ? "courses" : "permissions"} className="min-w-0">
            <TabsList className={tabNavListClassName}>
              {canReadReports && (
                <TabsTrigger
                  className={tabNavTriggerClassName}
                  data-testid={USER_PAGE_HANDLES.COURSES_TAB}
                  value="courses"
                >
                  {t("learningOverview.courses")}
                </TabsTrigger>
              )}
              <TabsTrigger
                className={tabNavTriggerClassName}
                data-testid={USER_PAGE_HANDLES.PERMISSIONS_TAB}
                value="permissions"
              >
                {t("adminUserView.tabs.permissions")}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="courses" className="pt-mds-16">
              <LearningCourses scope={learningScope} hasHeading={false} />
            </TabsContent>
            <TabsContent value="permissions" className="pt-mds-16">
              <section
                aria-label={t("adminUserView.permissions.title")}
                className="rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24"
              >
                <PermissionsMatrix roles={permissionsRole} permissionsOrder={permissionsOrder} />
              </section>
            </TabsContent>
          </Tabs>
          <div className="flex min-w-0 flex-col gap-mds-24">
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-base font-bold text-mds-text">
                  {t("adminUserView.editUserHeader")}
                </h2>
                <Button
                  data-testid={USER_PAGE_HANDLES.SAVE_BUTTON}
                  type="submit"
                  disabled={!isDirty}
                  className="min-w-28"
                >
                  {t("common.button.save")}
                </Button>
              </div>
              <div className="flex flex-col gap-mds-16">
                {displayedFields.map((field) => (
                  <div key={field}>
                    <Label className="mb-2 inline-block">{getFieldLabel(field)}</Label>
                    <UserInfo name={field} control={control} isEditing user={user} />
                  </div>
                ))}
              </div>
              {showManagedGroups && (
                <section className="mt-6 border-t border-neutral-200 pt-5">
                  <div className="mb-4 flex items-center gap-2">
                    <h3 className="text-sm font-bold text-mds-text">
                      {t("adminUserView.field.managedGroups")}
                    </h3>
                    <TooltipProvider delayDuration={0}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            className="rounded-full text-neutral-500 hover:text-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                            aria-label={t("adminUserView.managedGroupsTooltip")}
                          >
                            <Info className="size-4" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                          {t("adminUserView.managedGroupsTooltip")}
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                  <UserInfo name="managedGroupIds" control={control} isEditing user={user} />
                </section>
              )}
            </form>
            {canReadCertificates && <UserCertificates userId={id} />}
          </div>
        </div>
      </div>
    </PageWrapper>
  );
};

export default User;
