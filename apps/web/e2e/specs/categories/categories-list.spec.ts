import { USER_ROLE } from "~/config/userRoles";

import { CATEGORIES_PAGE_HANDLES, CATEGORY_PAGE_HANDLES } from "../../data/categories/handles";
import { COURSES_PAGE_HANDLES } from "../../data/courses/handles";
import { expect, test } from "../../fixtures/test.fixture";
import { filterCategoriesFlow } from "../../flows/categories/filter-categories.flow";
import { openCategoriesPageFlow } from "../../flows/categories/open-categories-page.flow";
import { openCategoryDetailsFromListFlow } from "../../flows/categories/open-category-details-from-list.flow";
import { selectCategoriesFlow } from "../../flows/categories/select-categories.flow";

test("admin can browse, filter, sort, select, and open category details", async ({
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const categoryFactory = factories.createCategoryFactory();
    const prefix = `categories-list-${Date.now()}`;
    const titles = ["Alpha", "Beta", "Gamma"] as const;
    const categories = await categoryFactory.createMany(3, (index) => ({
      title: `${prefix}-${titles[index]}`,
    }));

    cleanup.add(async () => {
      await categoryFactory.deleteMany(categories.map((category) => category.id));
    });

    await openCategoriesPageFlow(page);
    await filterCategoriesFlow(page, { title: prefix });

    const visibleRows = page.getByTestId(CATEGORIES_PAGE_HANDLES.TABLE_BODY).getByRole("row");

    await expect(visibleRows).toHaveCount(3);

    await page.getByTestId(CATEGORIES_PAGE_HANDLES.SORT_TITLE).click();
    await expect(visibleRows.first()).toHaveAttribute(
      "data-testid",
      CATEGORIES_PAGE_HANDLES.row(categories[0].id),
    );

    await selectCategoriesFlow(page, [categories[1].id]);
    await expect(
      page.getByTestId(CATEGORIES_PAGE_HANDLES.rowCheckbox(categories[1].id)),
    ).toHaveAttribute("data-state", "checked");

    await openCategoryDetailsFromListFlow(page, categories[1].id);

    await expect(page).toHaveURL(new RegExp(`/admin/categories/${categories[1].id}$`));
    await expect(page.getByTestId(CATEGORY_PAGE_HANDLES.PAGE)).toBeVisible();
  });
});

test("admin can go back from categories to course management", async ({ withWorkerPage }) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    await openCategoriesPageFlow(page);
    await page.getByTestId(CATEGORIES_PAGE_HANDLES.COURSES_LINK).click();

    await expect(page.getByTestId(COURSES_PAGE_HANDLES.PAGE)).toBeVisible();
  });
});
