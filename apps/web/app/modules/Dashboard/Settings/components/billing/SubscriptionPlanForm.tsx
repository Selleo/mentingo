import { SUBSCRIPTION_INTERVALS, type SubscriptionInterval } from "@repo/shared";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import { BillingCheckbox } from "./BillingCheckbox";

import type { SubscriptionSelection, TenantSubscription } from "./billing.types";

type SubscriptionPlanFormProps = Pick<
  TenantSubscription,
  "activeUsersCount" | "availablePluginIds"
> & {
  title: string;
  description: string;
  minimumSeats: number;
  previousSelection: SubscriptionSelection | null;
  onCancel?: () => void;
  onSelectPlan: (selection: SubscriptionSelection) => void;
};

export function SubscriptionPlanForm({
  title,
  description,
  minimumSeats,
  activeUsersCount,
  availablePluginIds,
  previousSelection,
  onCancel,
  onSelectPlan,
}: SubscriptionPlanFormProps) {
  const { t } = useTranslation();

  const [seats, setSeats] = useState(String(previousSelection?.seats ?? minimumSeats));
  const [interval, setInterval] = useState<SubscriptionInterval>(
    previousSelection?.interval ?? SUBSCRIPTION_INTERVALS.YEARLY,
  );
  const [pluginIds, setPluginIds] = useState(previousSelection?.pluginIds ?? []);

  const seatsCount = Number(seats);
  const hasEnoughSeats = Number.isInteger(seatsCount) && seatsCount >= minimumSeats;

  const showPrice = (event: FormEvent) => {
    event.preventDefault();

    if (hasEnoughSeats) onSelectPlan({ seats: seatsCount, interval, pluginIds });
  };

  return (
    <form onSubmit={showPrice} noValidate data-testid={SETTINGS_PAGE_HANDLES.BILLING_PLAN_FORM}>
      <SettingsSection
        title={title}
        description={description}
        contentClassName="flex flex-col gap-mds-24"
        footer={
          <>
            {onCancel && (
              <Button type="button" variant="outline" onClick={onCancel}>
                {t("common.button.cancel")}
              </Button>
            )}
            <Button
              type="submit"
              disabled={!hasEnoughSeats}
              data-testid={SETTINGS_PAGE_HANDLES.BILLING_SHOW_PRICE}
            >
              {t("tenantSubscription.plan.showPrice")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-mds-8">
          <Label htmlFor="billing-seats">{t("tenantSubscription.plan.seats")}</Label>
          <Input
            id="billing-seats"
            type="number"
            inputMode="numeric"
            className="max-w-40"
            min={minimumSeats}
            step={1}
            value={seats}
            onChange={(event) => setSeats(event.target.value)}
            aria-invalid={!hasEnoughSeats}
            aria-describedby="billing-seats-help"
            data-testid={SETTINGS_PAGE_HANDLES.BILLING_SEATS_INPUT}
          />
          <p id="billing-seats-help" className="text-xs text-mds-text-muted">
            {t("tenantSubscription.plan.seatsHelp", { users: activeUsersCount })}
          </p>
        </div>

        <fieldset className="flex flex-col gap-mds-8">
          <legend className="field-label mb-mds-8 text-mds-text">
            {t("tenantSubscription.plan.interval")}
          </legend>
          <RadioGroup
            value={interval}
            onValueChange={(nextInterval) => setInterval(nextInterval as SubscriptionInterval)}
          >
            {Object.values(SUBSCRIPTION_INTERVALS).map((intervalOption) => (
              <div key={intervalOption} className="flex items-center gap-mds-12">
                <RadioGroupItem
                  id={`billing-interval-${intervalOption}`}
                  value={intervalOption}
                  data-testid={SETTINGS_PAGE_HANDLES.billingInterval(intervalOption)}
                />
                <label
                  htmlFor={`billing-interval-${intervalOption}`}
                  className="text-sm text-mds-text"
                >
                  {t(`tenantSubscription.intervals.${intervalOption}`)}
                </label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>

        {availablePluginIds.length > 0 && (
          <fieldset className="flex flex-col gap-mds-8">
            <legend className="field-label mb-mds-8 text-mds-text">
              {t("tenantSubscription.plan.plugins")}
            </legend>
            {availablePluginIds.map((pluginId) => (
              <BillingCheckbox
                key={pluginId}
                id={`billing-plugin-${pluginId}`}
                checked={pluginIds.includes(pluginId)}
                onCheckedChange={(isChecked) =>
                  setPluginIds((currentPluginIds) =>
                    isChecked
                      ? [...currentPluginIds, pluginId]
                      : currentPluginIds.filter((currentId) => currentId !== pluginId),
                  )
                }
                testId={SETTINGS_PAGE_HANDLES.billingPlugin(pluginId)}
              >
                {t(`tenantSubscription.plugins.${pluginId}`)}
              </BillingCheckbox>
            ))}
          </fieldset>
        )}
      </SettingsSection>
    </form>
  );
}
