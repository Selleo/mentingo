import { useParams } from "@remix-run/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useGroupById } from "~/api/queries/admin/useGroupById";
import { matchesRequirement } from "~/common/permissions/permission.utils";
import { getLocalizedResourceLanguage } from "~/components/LanguageSelector/utils";
import { PageHeader } from "~/components/PageHeader/PageHeader";
import { PageWrapper } from "~/components/PageWrapper";
import { routeAccessConfig } from "~/config/routeAccessConfig";
import { usePermissions } from "~/hooks/usePermissions";
import { DirectorySyncedGroupNotice } from "~/modules/Admin/Groups/components/DirectorySyncedGroupNotice";
import { EditGroupForm } from "~/modules/Admin/Groups/components/EditGroupForm";
import { GroupLanguageSelector } from "~/modules/Admin/Groups/components/GroupLanguageSelector";
import { GroupMembers } from "~/modules/Admin/Groups/components/GroupMembers";
import { getPeopleBreadcrumbs } from "~/modules/Admin/Users/utils/peopleBreadcrumbs";
import Loader from "~/modules/common/Loader/Loader";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { LearningCourses } from "~/modules/Reports/components/LearningCourses";
import { LearningKpis } from "~/modules/Reports/components/LearningKpis";
import { setPageTitle } from "~/utils/setPageTitle";

import { GROUP_PAGE_HANDLES } from "../../../../e2e/data/groups/handles";

import type { MetaFunction } from "@remix-run/react";
import type { ReactElement } from "react";
import type { LearningScope } from "~/modules/Reports/hooks/useLearningOverview";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.editGroup");

const EditGroup = (): ReactElement => {
  const { id: groupId } = useParams();

  const { t } = useTranslation();
  const { permissions } = usePermissions();
  const canOpenUsers = matchesRequirement(permissions, routeAccessConfig["admin/users/*"]);

  const appLanguage = useLanguageStore((state) => state.language);
  const [selectedGroupLanguage, setSelectedGroupLanguage] = useState(appLanguage);

  const { data, isLoading } = useGroupById(groupId ?? "", selectedGroupLanguage);

  if (isLoading)
    return (
      <div className="flex h-full items-center justify-center">
        <Loader />
      </div>
    );

  if (!data) throw new Error(t("adminGroupsView.updateGroup.groupNotFound"));

  const { effectiveLanguage, formKey, selectorProps } = getLocalizedResourceLanguage({
    value: selectedGroupLanguage,
    onChange: setSelectedGroupLanguage,
    baseLanguage: data.baseLanguage,
    availableLocales: data.availableLocales,
    formKeyParts: [data.id, data.name, data.characteristic ?? ""],
  });

  const learningScope: LearningScope = { type: "group", id: data.id, label: data.name };

  return (
    <PageWrapper
      breadcrumbs={[
        ...getPeopleBreadcrumbs(t, "groups"),
        { title: data.name, href: `/admin/groups/${data.id}` },
      ]}
    >
      <div data-testid={GROUP_PAGE_HANDLES.PAGE} className="flex flex-col gap-mds-24">
        <PageHeader title={data.name} headingTestId={GROUP_PAGE_HANDLES.HEADING} />
        {data.isDirectoryManaged && <DirectorySyncedGroupNotice />}
        <LearningKpis scope={learningScope} />
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-mds-24 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="flex min-w-0 flex-col gap-mds-32">
            <LearningCourses scope={learningScope} />
            {canOpenUsers && <GroupMembers groupId={data.id} groupName={data.name} />}
          </div>
          <EditGroupForm
            key={formKey}
            formKey={formKey}
            group={data}
            groupId={data.id}
            language={effectiveLanguage}
            languageSelector={<GroupLanguageSelector group={data} {...selectorProps} />}
          />
        </div>
      </div>
    </PageWrapper>
  );
};

export default EditGroup;
