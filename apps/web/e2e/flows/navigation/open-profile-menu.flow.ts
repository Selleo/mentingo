import { expect, type Page } from "@playwright/test";

import { NAVIGATION_HANDLES } from "../../data/navigation/handles";

/**
 * Opens a top bar menu until the given item is visible.
 * Decides from the trigger's expanded state, not the item: right after picking an item the
 * previous menu is still animating closed, so its items stay visible but are about to detach.
 * A click can also land while that menu returns focus and leave it closed, so retry the click.
 */
const openTopBarMenuFlow = async (page: Page, triggerHandle: string, itemHandle: string) => {
  const trigger = page.getByTestId(triggerHandle);
  const item = page.getByTestId(itemHandle);

  await expect(trigger).toBeVisible();
  await expect(async () => {
    if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 });
    await expect(item).toBeVisible({ timeout: 1_000 });
  }).toPass();
};

/** Opens the account menu (avatar, name and role) in the top bar. */
export const openProfileMenuFlow = (page: Page, itemHandle: string) =>
  openTopBarMenuFlow(page, NAVIGATION_HANDLES.PROFILE_FOOTER, itemHandle);

/** Opens the "?" help menu (information, help and tutorials, assistant) in the top bar. */
export const openHelpMenuFlow = (page: Page, itemHandle: string) =>
  openTopBarMenuFlow(page, NAVIGATION_HANDLES.HELP_MENU_TRIGGER, itemHandle);
