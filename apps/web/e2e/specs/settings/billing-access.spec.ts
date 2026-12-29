import { USER_ROLE } from "~/config/userRoles";
import {
  ACTIVE_SUBSCRIPTION,
  APPROVED_ORGANIZATION,
} from "~/modules/Dashboard/Settings/components/billing/BillingTabContent.scenarios";

import { SETTINGS_PAGE_HANDLES } from "../../data/settings/handles";
import { expect, test } from "../../fixtures/test.fixture";
import { mockTenantSubscriptionFlow } from "../../flows/settings/mock-tenant-subscription.flow";
import { openSettingsPageFlow } from "../../flows/settings/open-settings-page.flow";

for (const role of [USER_ROLE.student, USER_ROLE.contentCreator]) {
  test(`${role} does not see the billing of the organization`, async ({ withWorkerPage }) => {
    await withWorkerPage(role, async ({ page }) => {
      await mockTenantSubscriptionFlow(page, {
        ...APPROVED_ORGANIZATION,
        subscription: ACTIVE_SUBSCRIPTION,
      });
      await openSettingsPageFlow(page);

      await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_TAB)).toHaveCount(0);
    });
  });
}

test("admin of an organization billed by hand is not offered online billing", async ({
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    await openSettingsPageFlow(page);

    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.ORGANIZATION_TAB)).toBeVisible();
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.BILLING_TAB)).toHaveCount(0);
  });
});
