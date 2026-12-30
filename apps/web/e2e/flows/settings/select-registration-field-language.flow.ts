import { SETTINGS_PAGE_HANDLES } from "../../data/settings/handles";

import type { Page } from "@playwright/test";
import type { SupportedLanguages } from "@repo/shared";

/** Switches the open registration field dialog to the label in the given language. */
export const selectRegistrationFieldLanguageFlow = async (
  page: Page,
  index: number,
  language: SupportedLanguages,
) => {
  await page.getByTestId(SETTINGS_PAGE_HANDLES.registrationFormFieldLanguageSelect(index)).click();
  await page
    .getByTestId(SETTINGS_PAGE_HANDLES.registrationFormFieldLanguageOption(index, language))
    .click();
};
