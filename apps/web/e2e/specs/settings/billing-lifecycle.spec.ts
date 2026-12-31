import { SUBSCRIPTION_INTERVALS, SUBSCRIPTION_LEGAL_DOCUMENTS } from "@repo/shared";

import { USER_ROLE } from "~/config/userRoles";
import { CHECKOUT_OUTCOMES } from "~/modules/Dashboard/Settings/components/billing/billing.constants";
import {
  ACTIVE_SUBSCRIPTION,
  APPROVED_ORGANIZATION,
  OVERDUE_SUBSCRIPTION,
} from "~/modules/Dashboard/Settings/components/billing/BillingTabContent.scenarios";

import { SETTINGS_PAGE_HANDLES } from "../../data/settings/handles";
import { expect, test } from "../../fixtures/test.fixture";
import {
  mockTenantSubscriptionFlow,
  OVERDUE_PAYMENT_PAGE_URL,
  PAYMENT_PAGE_URL,
} from "../../flows/settings/mock-tenant-subscription.flow";
import { openBillingSettingsFlow } from "../../flows/settings/open-billing-settings.flow";

const SUBSCRIBED_ORGANIZATION = { ...APPROVED_ORGANIZATION, subscription: ACTIVE_SUBSCRIPTION };

test("admin confirms the company, waits for its approval and buys a subscription", async ({
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const { approveCompany, confirmPayment } = await mockTenantSubscriptionFlow(page, {
      ...APPROVED_ORGANIZATION,
      account: null,
      suggestedAccount: APPROVED_ORGANIZATION.account,
    });
    await openBillingSettingsFlow(page);
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_PLAN_FORM)).toHaveCount(0);

    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_COMPANY_SAVE).click();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_APPROVAL_PENDING)).toBeVisible();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SHOW_PRICE).click();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SUMMARY)).toBeVisible();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_ORDER)).toHaveCount(0);

    approveCompany();
    await openBillingSettingsFlow(page);
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_APPROVAL_PENDING)).toHaveCount(0);

    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SEATS_INPUT).fill("44");
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SHOW_PRICE)).toBeDisabled();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SEATS_INPUT).fill("60");
    await page
      .getByTestId(SETTINGS_PAGE_HANDLES.billingInterval(SUBSCRIPTION_INTERVALS.MONTHLY))
      .click();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SHOW_PRICE).click();

    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_ORDER)).toBeDisabled();
    await page
      .getByTestId(SETTINGS_PAGE_HANDLES.billingDocument(SUBSCRIPTION_LEGAL_DOCUMENTS.TERMS))
      .click();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_ORDER).click();
    await expect(page).toHaveURL(PAYMENT_PAGE_URL);

    await openBillingSettingsFlow(page, CHECKOUT_OUTCOMES.RETURNED);
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CHECKOUT_NOTICE)).toBeVisible();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SUBSCRIPTION)).toHaveCount(0);
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_PLAN_FORM)).toHaveCount(0);

    confirmPayment();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SUBSCRIPTION)).toContainText("60");
  });
});

test("admin pays for added seats at once and plans fewer seats for the renewal", async ({
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const { confirmPayment } = await mockTenantSubscriptionFlow(page, SUBSCRIBED_ORGANIZATION);
    const subscription = page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SUBSCRIPTION);
    await openBillingSettingsFlow(page);

    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CHANGE_PLAN).click();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SEATS_INPUT).fill("80");
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SHOW_PRICE).click();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CHANGE_SUMMARY)).toContainText(
      "80",
    );
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CONFIRM_CHANGE).click();
    await expect(page).toHaveURL(PAYMENT_PAGE_URL);

    await openBillingSettingsFlow(page, CHECKOUT_OUTCOMES.RETURNED);
    await expect(subscription).toContainText("60");
    confirmPayment();
    await expect(subscription).toContainText("80");

    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CHANGE_PLAN).click();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SEATS_INPUT).fill("50");
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_SHOW_PRICE).click();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CONFIRM_CHANGE).click();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_WITHDRAW_CHANGE)).toBeVisible();
    await expect(subscription).toContainText("80");
    await expect(subscription).toContainText("50");

    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_WITHDRAW_CHANGE).click();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CONFIRM_CHANGE).click();
    await expect(subscription).toBeVisible();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_WITHDRAW_CHANGE)).toHaveCount(0);
  });
});

test("admin cancels the subscription and takes the cancellation back", async ({
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    await mockTenantSubscriptionFlow(page, SUBSCRIBED_ORGANIZATION);
    await openBillingSettingsFlow(page);

    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CANCEL).click();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CANCELLATION)).toBeVisible();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CONFIRM_CANCELLATION).click();

    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_RESUME)).toBeVisible();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CHANGE_PLAN)).toHaveCount(0);

    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_RESUME).click();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_CHANGE_PLAN)).toBeVisible();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_RESUME)).toHaveCount(0);
  });
});

test("admin is led to the unpaid renewal", async ({ withWorkerPage }) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    await mockTenantSubscriptionFlow(page, {
      ...APPROVED_ORGANIZATION,
      subscription: OVERDUE_SUBSCRIPTION,
    });
    await openBillingSettingsFlow(page);

    await page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_PAY_OVERDUE).click();
    await expect(page).toHaveURL(OVERDUE_PAYMENT_PAGE_URL);
  });
});
