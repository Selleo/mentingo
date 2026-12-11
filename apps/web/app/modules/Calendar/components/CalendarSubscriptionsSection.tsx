import { Lock, Plus, Settings2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useUpdateCalendarSubscriptionPreferences } from "~/api/mutations/calendar/useUpdateCalendarSubscriptionPreferences";
import { useVisibleCalendarSubscriptions } from "~/api/queries/calendar/useVisibleCalendarSubscriptions";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";

import { CALENDAR_SIDEBAR_ROW_CLASS_NAME, CalendarSidebarSection } from "./CalendarSidebarSection";
import { CalendarSubscriptionColorPicker } from "./CalendarSubscriptionColorPicker";

import type { VisibleCalendarSubscription } from "../calendarSubscription.types";

type CalendarSubscriptionsSectionProps = {
  canManageSubscriptions: boolean;
  onManageSubscriptions: () => void;
};

export function CalendarSubscriptionsSection({
  canManageSubscriptions,
  onManageSubscriptions,
}: CalendarSubscriptionsSectionProps) {
  const { t } = useTranslation();
  const { data: subscriptions = [] } = useVisibleCalendarSubscriptions();

  if (!subscriptions.length && !canManageSubscriptions) return null;

  const manageAction = canManageSubscriptions && (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="size-8 p-0 text-mds-text-muted hover:text-mds-text"
            onClick={onManageSubscriptions}
            aria-label={t("calendarSubscription.action.manage")}
          >
            <Settings2 className="size-4" aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t("calendarSubscription.action.manage")}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );

  return (
    <div className="border-t border-mds-border pt-mds-16">
      <CalendarSidebarSection title={t("calendarSubscription.sidebar.title")} action={manageAction}>
        {subscriptions.length ? (
          <ul className="flex flex-wrap gap-x-mds-8 lg:flex-col lg:flex-nowrap">
            {subscriptions.map((subscription) => (
              <CalendarSubscriptionSidebarItem key={subscription.id} subscription={subscription} />
            ))}
          </ul>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="mx-mds-8 gap-mds-8"
            onClick={onManageSubscriptions}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t("calendarSubscription.sidebar.addCalendar")}
          </Button>
        )}
      </CalendarSidebarSection>
    </div>
  );
}

function CalendarSubscriptionSidebarItem({
  subscription,
}: {
  subscription: VisibleCalendarSubscription;
}) {
  const { t } = useTranslation();
  const { mutate: updatePreferences, isPending } = useUpdateCalendarSubscriptionPreferences();
  const checkboxId = `calendar-subscription-${subscription.id}`;

  const updateVisibility = (isVisible: boolean) =>
    updatePreferences({ subscriptionId: subscription.id, preferences: { isVisible } });

  const updateColor = (color: string | null) =>
    updatePreferences({ subscriptionId: subscription.id, preferences: { color } });

  return (
    <li className={CALENDAR_SIDEBAR_ROW_CLASS_NAME}>
      <Checkbox
        id={checkboxId}
        checked={subscription.isVisible}
        disabled={subscription.isAlwaysVisible || isPending}
        onCheckedChange={(checked) => updateVisibility(checked === true)}
        style={{
          backgroundColor: subscription.isVisible ? subscription.color : undefined,
          borderColor: subscription.color,
        }}
        className="shrink-0 data-[state=checked]:text-white disabled:cursor-default disabled:opacity-100"
      />
      <label
        htmlFor={checkboxId}
        className="min-w-0 flex-1 cursor-pointer truncate text-mds-body-sm text-mds-text-body"
        title={subscription.name}
      >
        {subscription.name}
      </label>
      {subscription.isAlwaysVisible && (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Lock
                className="size-3.5 shrink-0 text-mds-text-muted"
                aria-label={t("calendarSubscription.sidebar.alwaysVisible")}
              />
            </TooltipTrigger>
            <TooltipContent>{t("calendarSubscription.sidebar.alwaysVisible")}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}
      <CalendarSubscriptionColorPicker
        color={subscription.color}
        label={t("calendarSubscription.sidebar.changeColor", { name: subscription.name })}
        disabled={isPending}
        onColorChange={updateColor}
        onResetColor={() => updateColor(null)}
      />
    </li>
  );
}
