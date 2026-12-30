import { useTranslation } from "react-i18next";

import { Form, FormControl, FormField, FormItem, FormMessage } from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { RequiredTick } from "~/modules/Admin/Groups/components/RequiredTick";

import { GROUP_FORM_HANDLES } from "../../../../../e2e/data/groups/handles";

import type { ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import type { GroupFormValues } from "~/modules/Admin/Groups/group.utils";

interface CreateGroupProps {
  form: UseFormReturn<GroupFormValues>;
  handleSubmit: (group: GroupFormValues) => Promise<void>;
  languageSelector?: ReactNode;
  /** Form buttons shown under the fields when the page header has none. */
  actions?: ReactNode;
}

const CreateGroupCard = ({ form, handleSubmit, languageSelector, actions }: CreateGroupProps) => {
  const { t } = useTranslation();
  return (
    <section className="flex w-full flex-col gap-mds-24 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-bold text-mds-text">
          {t("adminGroupsView.newGroup.card.header")}
        </h2>
        <p className="body-sm text-mds-text-muted">
          {t("adminGroupsView.newGroup.card.subheader")}
        </p>
      </div>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col gap-mds-16">
          {languageSelector}
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <Label htmlFor="name" className="text">
                  <RequiredTick />
                  {t("adminGroupsView.newGroup.fields.name")}
                </Label>
                <FormControl>
                  <Input id="name" {...field} data-testid={GROUP_FORM_HANDLES.NAME_INPUT} />
                </FormControl>
                <FormMessage data-testid={GROUP_FORM_HANDLES.NAME_ERROR} />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="characteristic"
            render={({ field }) => (
              <FormItem>
                <Label htmlFor="characteristic" className="text">
                  {t("adminGroupsView.newGroup.fields.characteristic")}
                </Label>
                <FormControl>
                  <Textarea
                    id="characteristic"
                    {...field}
                    className="min-h-32 resize-none"
                    data-testid={GROUP_FORM_HANDLES.CHARACTERISTIC_INPUT}
                  />
                </FormControl>
                <FormMessage data-testid={GROUP_FORM_HANDLES.CHARACTERISTIC_ERROR} />
              </FormItem>
            )}
          />
        </form>
      </Form>
      <p className="body-sm text-mds-text-muted">{t("adminGroupsView.newGroup.card.footer")}</p>
      {actions && <div className="flex flex-wrap justify-end gap-mds-8">{actions}</div>}
    </section>
  );
};
export default CreateGroupCard;
