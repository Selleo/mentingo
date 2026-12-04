import { expect, type Page } from "@playwright/test";

import { NAVIGATION_HANDLES } from "../../data/navigation/handles";

import { prepareNavigationPageFlow } from "./prepare-navigation-page.flow";

/**
 * The simple logo (signet) shows only in the collapsed desktop sidebar (2xl and up); below 2xl the
 * drawer shows the full logo. Collapses the sidebar, checks the signet and expands it again.
 */
export const assertCollapsedSidebarSignetFlow = async (page: Page, signetTestId: string) => {
  await prepareNavigationPageFlow(page);
  const collapseToggle = page.getByTestId(NAVIGATION_HANDLES.SIDEBAR_COLLAPSE_TOGGLE);

  await collapseToggle.click();
  await expect(collapseToggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId(signetTestId)).toBeVisible();

  await collapseToggle.click();
  await expect(collapseToggle).toHaveAttribute("aria-expanded", "true");
};
