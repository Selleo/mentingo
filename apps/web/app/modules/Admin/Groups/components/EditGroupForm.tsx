import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { useUpdateGroup } from "~/api/mutations/admin/useUpdateGroup";
import CreateGroupCard from "~/modules/Admin/Groups/components/CreateGroupCard";
import { GroupFormActions } from "~/modules/Admin/Groups/components/GroupFormActions";
import { groupFormSchema } from "~/modules/Admin/Groups/group.utils";

import type { SupportedLanguages } from "@repo/shared";
import type { ReactElement } from "react";
import type { GetGroupByIdResponse } from "~/api/generated-api";
import type { GroupFormValues } from "~/modules/Admin/Groups/group.utils";

type EditGroupFormProps = {
  formKey: string;
  group: GetGroupByIdResponse["data"];
  groupId: string;
  language: SupportedLanguages;
  languageSelector: ReactElement;
};

export const EditGroupForm = ({
  formKey,
  group,
  groupId,
  language,
  languageSelector,
}: EditGroupFormProps): ReactElement => {
  const { mutateAsync: updateGroupMutation } = useUpdateGroup(groupId);

  const form = useForm<GroupFormValues>({
    resolver: zodResolver(groupFormSchema),
    defaultValues: {
      name: group.name,
      characteristic: group.characteristic ?? "",
      language,
    },
  });

  const handleSubmit = async (groupValues: GroupFormValues) => {
    await updateGroupMutation(groupValues);
  };

  return (
    <CreateGroupCard
      key={formKey}
      form={form}
      handleSubmit={handleSubmit}
      languageSelector={languageSelector}
      actions={<GroupFormActions onSubmit={() => form.handleSubmit(handleSubmit)()} />}
    />
  );
};
