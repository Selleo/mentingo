import { USER_ROLE } from "~/config/userRoles";
import { AUTOMATIONS_PAGE_HANDLES } from "~/modules/Admin/Automations/automationsTable.constants";

import { EDITED_AUTOMATION, EDITED_AUTOMATION_ID } from "../../data/automations/automations.data";
import { expect, test } from "../../fixtures/test.fixture";
import { mockAutomationsListFlow } from "../../flows/automations/mock-automations-list.flow";

test("an enabled automation shows the rule that is running and flags unapplied edits", async ({
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    await mockAutomationsListFlow(page, [EDITED_AUTOMATION]);

    await page.goto("/admin/automations");

    const card = page.getByTestId(AUTOMATIONS_PAGE_HANDLES.row(EDITED_AUTOMATION_ID));
    await expect(card.getByTestId(AUTOMATIONS_PAGE_HANDLES.EMAIL_COUNT)).toContainText("1");
    await expect(card.getByTestId(AUTOMATIONS_PAGE_HANDLES.UNAPPLIED_BADGE)).toBeVisible();
  });
});
