import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useUpdateCalendarSubscriptionPreferences } from "~/api/mutations/calendar/useUpdateCalendarSubscriptionPreferences";
import { useVisibleCalendarSubscriptions } from "~/api/queries/calendar/useVisibleCalendarSubscriptions";
import { Checkbox } from "~/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";

import { CalendarSubscriptionColorPicker } from "./CalendarSubscriptionColorPicker";

import type { VisibleCalendarSubscription } from "../calendarSubscription.types";

export function CalendarSubscriptionsSidebar() {
  const { t } = useTranslation();
  const { data: subscriptions = [] } = useVisibleCalendarSubscriptions();

  if (!subscriptions.length) return null;

  return (
    <aside
      className="flex shrink-0 flex-col gap-mds-8 self-start rounded-mds-card border border-mds-border bg-mds-bg-surface px-mds-12 py-mds-12 max-lg:w-full lg:max-h-full lg:w-52 lg:overflow-y-auto"
      aria-label={t("calendarSubscription.sidebar.title")}
    >
      <h2 className="px-1 font-mds-display text-mds-body-sm font-semibold text-mds-text">
        {t("calendarSubscription.sidebar.title")}
      </h2>

      <ul className="flex flex-wrap gap-x-mds-12 gap-y-1 lg:flex-col lg:flex-nowrap lg:gap-0">
        {subscriptions.map((subscription) => (
          <CalendarSubscriptionSidebarItem key={subscription.id} subscription={subscription} />
        ))}
      </ul>
    </aside>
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
    <li className="group flex min-w-0 items-center gap-2 rounded-mds-control px-1 py-1.5 hover:bg-mds-bg-subtle">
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
