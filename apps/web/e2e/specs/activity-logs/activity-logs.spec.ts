import { USER_ROLE } from "~/config/userRoles";

import { ACTIVITY_LOGS_PAGE_HANDLES } from "../../data/activity-logs/handles";
import { expect, test } from "../../fixtures/test.fixture";

test("admin can expand an activity log row to see its details", async ({ withWorkerPage }) => {
  // Signing the worker in has already recorded at least one event.
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    await page.goto("/admin/activity-logs");

    const row = page.getByTestId(new RegExp(`^${ACTIVITY_LOGS_PAGE_HANDLES.ROW_PREFIX}`)).first();
    await expect(row.locator("svg").last()).toBeVisible();
    await expect(row).toHaveAttribute("aria-expanded", "false");

    await row.click();
    await expect(row).toHaveAttribute("aria-expanded", "true");
  });
});
