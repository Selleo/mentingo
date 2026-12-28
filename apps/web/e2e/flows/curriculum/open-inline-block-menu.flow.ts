import { RICH_TEXT_HANDLES } from "../../data/common/handles";
import { LEARNING_HANDLES } from "../../data/learning/handles";

import type { Page } from "@playwright/test";

/** Hover in the first insertion gap, between the formatting tools and the text. */
export async function openInlineBlockMenuFlow(page: Page) {
  const content = page.getByTestId(RICH_TEXT_HANDLES.CONTENT);
  const first = content.getByRole("paragraph").first();
  await first.scrollIntoViewIfNeeded();
  const [documentBox, paragraph] = await Promise.all([content.boundingBox(), first.boundingBox()]);
  if (!documentBox || !paragraph) throw new Error("Cannot locate the start of the lesson body");
  const x = documentBox.x + documentBox.width / 2;
  const y = (documentBox.y + paragraph.y) / 2;
  await page.mouse.move(x, y);
  await page.getByTestId(LEARNING_HANDLES.INLINE_ADD_BLOCK).waitFor({ state: "visible" });
  // Locator clicks can scroll the hover-only button out from under the pointer.
  await page.mouse.click(x, y);
}
