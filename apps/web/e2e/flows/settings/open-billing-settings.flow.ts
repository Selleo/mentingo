import {
  CHECKOUT_ORDER_QUERY_PARAM,
  CHECKOUT_QUERY_PARAM,
} from "~/modules/Dashboard/Settings/components/billing/billing.constants";
import { PENDING_ORDER } from "~/modules/Dashboard/Settings/components/billing/BillingTabContent.scenarios";
import { SETTINGS_TAB_QUERY_PARAM, SETTINGS_TABS } from "~/modules/Dashboard/Settings/constants";

import { SETTINGS_PAGE_HANDLES } from "../../data/settings/handles";
import { expect } from "../../fixtures/test.fixture";

import type { Page } from "@playwright/test";
import type { CHECKOUT_OUTCOMES } from "~/modules/Dashboard/Settings/components/billing/billing.constants";

type CheckoutOutcome = (typeof CHECKOUT_OUTCOMES)[keyof typeof CHECKOUT_OUTCOMES];

/** Opens billing by its address, the way emails and the payment page lead back to it. */
export const openBillingSettingsFlow = async (page: Page, checkoutOutcome?: CheckoutOutcome) => {
  const query = new URLSearchParams({
    [SETTINGS_TAB_QUERY_PARAM]: SETTINGS_TABS.BILLING,
    ...(checkoutOutcome && {
      [CHECKOUT_QUERY_PARAM]: checkoutOutcome,
      [CHECKOUT_ORDER_QUERY_PARAM]: PENDING_ORDER.id,
    }),
  });

  await page.goto(`/settings?${query}`);
  await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CONTENT)).toBeVisible();
};
