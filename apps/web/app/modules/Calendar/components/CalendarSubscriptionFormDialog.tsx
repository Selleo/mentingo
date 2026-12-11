import { zodResolver } from "@hookform/resolvers/zod";
import {
  CALENDAR_SUBSCRIPTION_DEFAULT_COLOR,
  CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES,
} from "@repo/shared";
import { Globe, UserRound, UsersRound } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useCreateCalendarSubscription } from "~/api/mutations/calendar/useCreateCalendarSubscription";
import { useUpdateCalendarSubscription } from "~/api/mutations/calendar/useUpdateCalendarSubscription";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import {
  getSegmentedControlItemClassName,
  segmentedControlClassName,
} from "~/components/ui/segmented-control";
import { Switch } from "~/components/ui/switch";
import { cn } from "~/lib/utils";

import {
  CalendarSubscriptionGroupPicker,
  CalendarSubscriptionUserPicker,
  formatAudienceUserLabel,
} from "./CalendarSubscriptionAudiencePicker";
import { CalendarSubscriptionColorPalette } from "./CalendarSubscriptionColorPalette";
import { getCalendarSubscriptionFormSchema } from "./calendarSubscriptionForm.schema";

import type {
  CalendarSubscriptionFormValues,
  ManagedCalendarSubscription,
} from "../calendarSubscription.types";
import type { CalendarSubscriptionVisibilityScope } from "@repo/shared";

type CalendarSubscriptionFormDialogProps = {
  open: boolean;
  subscription: ManagedCalendarSubscription | null;
  onOpenChange: (open: boolean) => void;
};

const VISIBILITY_SCOPE_OPTIONS = [
  CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.EVERYONE,
  CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS,
  CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.USERS,
] as const;

const buildInitialFormValues = (
  subscription: ManagedCalendarSubscription | null,
): CalendarSubscriptionFormValues => ({
  name: subscription?.name ?? "",
  feedUrl: "",
  defaultColor: subscription?.defaultColor ?? CALENDAR_SUBSCRIPTION_DEFAULT_COLOR,
  isAlwaysVisible: subscription?.isAlwaysVisible ?? false,
  visibilityScope:
    subscription?.visibilityScope ?? CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.EVERYONE,
  groups: subscription?.groups.map((group) => ({ value: group.id, label: group.name })) ?? [],
  users:
    subscription?.users.map((user) => ({ value: user.id, label: formatAudienceUserLabel(user) })) ??
    [],
});

export function CalendarSubscriptionFormDialog({
  open,
  subscription,
  onOpenChange,
}: CalendarSubscriptionFormDialogProps) {
  const { t } = useTranslation();
  const isEditing = subscription !== null;
  const { mutate: createSubscription, isPending: isCreatePending } =
    useCreateCalendarSubscription();
  const { mutate: updateSubscription, isPending: isUpdatePending } =
    useUpdateCalendarSubscription();
  const isPending = isCreatePending || isUpdatePending;

  const formSchema = useMemo(
    () => getCalendarSubscriptionFormSchema(t, !isEditing),
    [isEditing, t],
  );
  const form = useForm<CalendarSubscriptionFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: buildInitialFormValues(subscription),
  });
  const visibilityScope = form.watch("visibilityScope");

  useEffect(() => {
    if (open) form.reset(buildInitialFormValues(subscription));
  }, [form, open, subscription]);

  const closeDialog = () => onOpenChange(false);

  const submitSubscription = (values: CalendarSubscriptionFormValues) => {
    const body = {
      name: values.name,
      defaultColor: values.defaultColor,
      isAlwaysVisible: values.isAlwaysVisible,
      visibilityScope: values.visibilityScope,
      groupIds: values.groups.map(({ value }) => value),
      userIds: values.users.map(({ value }) => value),
    };
    const feedUrl = values.feedUrl.trim();

    if (subscription) {
      updateSubscription(
        { subscriptionId: subscription.id, body: { ...body, ...(feedUrl && { feedUrl }) } },
        { onSuccess: closeDialog },
      );
      return;
    }

    createSubscription({ ...body, feedUrl }, { onSuccess: closeDialog });
  };

  const getVisibilityScopeOption = (scope: CalendarSubscriptionVisibilityScope) =>
    match(scope)
      .with(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.EVERYONE, () => ({
        label: t("calendarSubscription.form.visibility.everyone"),
        Icon: Globe,
      }))
      .with(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS, () => ({
        label: t("calendarSubscription.form.visibility.groups"),
        Icon: UsersRound,
      }))
      .with(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.USERS, () => ({
        label: t("calendarSubscription.form.visibility.users"),
        Icon: UserRound,
      }))
      .exhaustive();

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isPending && onOpenChange(isOpen)}>
      <DialogContent className="z-[95] gap-mds-24 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? t("calendarSubscription.form.editTitle")
              : t("calendarSubscription.form.createTitle")}
          </DialogTitle>
          <DialogDescription>{t("calendarSubscription.form.description")}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            className="flex flex-col gap-mds-16"
            onSubmit={form.handleSubmit(submitSubscription)}
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("calendarSubscription.form.name")}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder={t("calendarSubscription.form.namePlaceholder")}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="feedUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("calendarSubscription.form.feedUrl")}</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="url"
                      autoComplete="off"
                      placeholder={
                        subscription
                          ? t("calendarSubscription.form.feedUrlKeepCurrent", {
                              host: subscription.feedHost,
                            })
                          : t("calendarSubscription.form.feedUrlPlaceholder")
                      }
                    />
                  </FormControl>
                  <FormDescription className="text-mds-body-sm text-mds-text-muted">
                    {t("calendarSubscription.form.feedUrlHelp")}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="defaultColor"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("calendarSubscription.form.defaultColor")}</FormLabel>
                  <CalendarSubscriptionColorPalette
                    selectedColor={field.value}
                    label={t("calendarSubscription.form.defaultColor")}
                    onColorSelect={field.onChange}
                    className="py-1"
                  />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="visibilityScope"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("calendarSubscription.form.visibility.label")}</FormLabel>
                  <div
                    role="radiogroup"
                    aria-label={t("calendarSubscription.form.visibility.label")}
                    className={cn(segmentedControlClassName, "flex w-full")}
                  >
                    {VISIBILITY_SCOPE_OPTIONS.map((scope) => {
                      const { label, Icon } = getVisibilityScopeOption(scope);
                      const isSelected = field.value === scope;

                      return (
                        <button
                          key={scope}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => field.onChange(scope)}
                          className={cn(getSegmentedControlItemClassName(isSelected), "flex-1")}
                        >
                          <Icon aria-hidden="true" />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </FormItem>
              )}
            />

            {visibilityScope === CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS && (
              <FormField
                control={form.control}
                name="groups"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <CalendarSubscriptionGroupPicker
                        value={field.value}
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {visibilityScope === CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.USERS && (
              <FormField
                control={form.control}
                name="users"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <CalendarSubscriptionUserPicker
                        value={field.value}
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="isAlwaysVisible"
              render={({ field }) => (
                <FormItem className="flex-row items-center justify-between gap-mds-16 rounded-mds-card border border-mds-border p-mds-12">
                  <div className="grid gap-1">
                    <FormLabel>{t("calendarSubscription.form.alwaysVisible")}</FormLabel>
                    <FormDescription className="text-mds-body-sm text-mds-text-muted">
                      {t("calendarSubscription.form.alwaysVisibleHelp")}
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />

            <DialogFooter className="pt-mds-8">
              <Button type="button" variant="outline" disabled={isPending} onClick={closeDialog}>
                {t("common.button.cancel")}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isEditing
                  ? t("calendarSubscription.action.save")
                  : t("calendarSubscription.action.add")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
