import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@remix-run/react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useCreateGroup } from "~/api/mutations/admin/useCreateGroup";
import { GROUPS_QUERY_KEY } from "~/api/queries/admin/useGroups";
import { queryClient } from "~/api/queryClient";
import { getLocalizedResourceLanguage } from "~/components/LanguageSelector/utils";
import { PageHeader } from "~/components/PageHeader/PageHeader";
import { PageWrapper } from "~/components/PageWrapper";
import CreateGroupCard from "~/modules/Admin/Groups/components/CreateGroupCard";
import { GroupFormActions } from "~/modules/Admin/Groups/components/GroupFormActions";
import { GroupLanguageSelector } from "~/modules/Admin/Groups/components/GroupLanguageSelector";
import { groupFormSchema } from "~/modules/Admin/Groups/group.utils";
import { getPeopleBreadcrumbs } from "~/modules/Admin/Users/utils/peopleBreadcrumbs";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { setPageTitle } from "~/utils/setPageTitle";

import { CREATE_GROUP_PAGE_HANDLES, GROUP_FORM_HANDLES } from "../../../../e2e/data/groups/handles";

import type { MetaFunction } from "@remix-run/react";
import type { ReactElement } from "react";
import type { GroupFormValues } from "~/modules/Admin/Groups/group.utils";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.createGroup");

const CreateGroup = (): ReactElement => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const language = useLanguageStore((state) => state.language);
  const { mutateAsync: createGroupMutation } = useCreateGroup();

  const form = useForm<GroupFormValues>({
    resolver: zodResolver(groupFormSchema),
    defaultValues: {
      name: "",
      characteristic: "",
      language,
    },
  });

  const selectedLanguage = form.watch("language");

  const { selectorProps } = getLocalizedResourceLanguage({
    value: selectedLanguage,
    onChange: (nextLanguage) => form.setValue("language", nextLanguage),
    formKeyParts: ["group", "create"],
  });

  const handleSubmit = async (group: GroupFormValues) => {
    try {
      await createGroupMutation(group);
      await queryClient.invalidateQueries({ queryKey: [GROUPS_QUERY_KEY] });
      navigate("/admin/groups");
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <PageWrapper
      className="flex h-full flex-col"
      breadcrumbs={[
        ...getPeopleBreadcrumbs(t, "groups"),
        {
          title: t("adminGroupsView.newGroup.header"),
          href: "/admin/groups/new",
        },
      ]}
    >
      <div data-testid={CREATE_GROUP_PAGE_HANDLES.PAGE} className="flex flex-col gap-mds-24">
        <PageHeader
          title={t("adminGroupsView.newGroup.header")}
          headingTestId={CREATE_GROUP_PAGE_HANDLES.HEADING}
          actions={<GroupFormActions onSubmit={() => form.handleSubmit(handleSubmit)()} />}
        />
        <CreateGroupCard
          form={form}
          handleSubmit={handleSubmit}
          languageSelector={
            <GroupLanguageSelector
              {...selectorProps}
              isCreateMode
              selectTestId={GROUP_FORM_HANDLES.LANGUAGE_SELECT}
            />
          }
        />
      </div>
    </PageWrapper>
  );
};

export default CreateGroup;
