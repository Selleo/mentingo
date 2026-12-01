import { LESSON_EDIT_MODE_HANDLES } from "../../data/learning/handles";

import type { Page } from "@playwright/test";

type HeadingLevel = 1 | 2 | 3 | 4;

/** Hovers the lower half of the editor's first block and inserts a heading below it via "+". */
export const insertInlineLessonHeadingFlow = async (
  page: Page,
  { level, text }: { level: HeadingLevel; text: string },
) => {
  const firstBlock = page
    .getByTestId(LESSON_EDIT_MODE_HANDLES.EDITOR)
    .locator(".ProseMirror > *")
    .first();
  const box = await firstBlock.boundingBox();
  if (!box) throw new Error("The lesson editor has no blocks to insert next to");

  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.75);
  await page.getByTestId(LESSON_EDIT_MODE_HANDLES.INSERT_BLOCK_BUTTON).click();
  await page.getByTestId(LESSON_EDIT_MODE_HANDLES.insertOption(`heading-${level}`)).click();
  await page.keyboard.type(text);
};
