import { USER_ROLE } from "~/config/userRoles";

import { COURSES_VIEW_TOGGLE_HANDLES } from "../../data/courses/handles";
import {
  NAVIGATION_HANDLES,
  PROVIDER_INFORMATION_PAGE_HANDLES,
} from "../../data/navigation/handles";
import { SETTINGS_PAGE_HANDLES } from "../../data/settings/handles";
import { PEOPLE_VIEW_SWITCH_HANDLES } from "../../data/users/handles";
import { expect, test } from "../../fixtures/test.fixture";
import { clickHandleAndExpectUrlFlow } from "../../flows/click-handle-and-expect-url.flow";
import { openManageMenuFlow } from "../../flows/navigation/open-manage-menu.flow";
import { openProfileMenuFlow } from "../../flows/navigation/open-profile-menu.flow";
import { prepareNavigationPageFlow } from "../../flows/navigation/prepare-navigation-page.flow";
import { ensureLearningPathsEnabled } from "../../utils/learning-paths";

const ROLE_NAVIGATION_EXPECTATIONS = [
  {
    role: USER_ROLE.admin,
    title: "admin",
    canManagePeople: true,
    canSeeManage: true,
  },
  {
    role: USER_ROLE.contentCreator,
    title: "content creator",
    canManagePeople: false,
    // Reports live in the Manage section and content creators can read them.
    canSeeManage: true,
  },
  {
    role: USER_ROLE.student,
    title: "student",
    canManagePeople: false,
    canSeeManage: false,
  },
] as const;

for (const { role, title, canManagePeople, canSeeManage } of ROLE_NAVIGATION_EXPECTATIONS) {
  test(`${title} can navigate the sidebar`, async ({ apiClient, withWorkerPage }) => {
    await withWorkerPage(role, async ({ page }) => {
      if (canManagePeople) await ensureLearningPathsEnabled(apiClient);
      await prepareNavigationPageFlow(page);
      await clickHandleAndExpectUrlFlow(page, NAVIGATION_HANDLES.COURSES_LINK, "/courses");

      await expect(page.getByTestId(NAVIGATION_HANDLES.COURSES_LINK)).toHaveAttribute(
        "aria-current",
        "page",
      );

      if (canManagePeople) {
        await openManageMenuFlow(page);

        await clickHandleAndExpectUrlFlow(page, NAVIGATION_HANDLES.USERS_LINK, "/admin/users");
        await clickHandleAndExpectUrlFlow(page, NAVIGATION_HANDLES.COURSES_LINK, "/courses");

        await openManageMenuFlow(page);
        await clickHandleAndExpectUrlFlow(page, NAVIGATION_HANDLES.USERS_LINK, "/admin/users");
        await clickHandleAndExpectUrlFlow(
          page,
          PEOPLE_VIEW_SWITCH_HANDLES.option("groups"),
          "/admin/groups",
        );
        await expect(page.getByTestId(NAVIGATION_HANDLES.USERS_LINK)).toHaveAttribute(
          "aria-current",
          "page",
        );
        await clickHandleAndExpectUrlFlow(page, NAVIGATION_HANDLES.COURSES_LINK, "/courses");

        await clickHandleAndExpectUrlFlow(
          page,
          COURSES_VIEW_TOGGLE_HANDLES.option("paths"),
          "/development-paths",
        );
      } else {
        await expect(page.getByTestId(NAVIGATION_HANDLES.USERS_LINK)).toHaveCount(0);
      }

      await expect(page.getByTestId(NAVIGATION_HANDLES.MANAGE_TOGGLE)).toHaveCount(
        canSeeManage ? 1 : 0,
      );
    });
  });

  test(`${title} can use the help and profile menus`, async ({ apiClient, withWorkerPage }) => {
    await withWorkerPage(role, async ({ page }) => {
      const currentUser = await apiClient.api.authControllerCurrentUser();

      await prepareNavigationPageFlow(page);
      await clickHandleAndExpectUrlFlow(page, NAVIGATION_HANDLES.COURSES_LINK, "/courses");

      await openProfileMenuFlow(page, NAVIGATION_HANDLES.PROVIDER_INFORMATION_LINK);
      await clickHandleAndExpectUrlFlow(
        page,
        NAVIGATION_HANDLES.PROVIDER_INFORMATION_LINK,
        "/provider-information",
      );
      await expect(page.getByTestId(PROVIDER_INFORMATION_PAGE_HANDLES.HEADING)).toBeVisible();

      await openProfileMenuFlow(page, NAVIGATION_HANDLES.PROFILE_LINK);
      await clickHandleAndExpectUrlFlow(
        page,
        NAVIGATION_HANDLES.PROFILE_LINK,
        new RegExp(`/profile/${currentUser.data.data.id}$`),
      );

      await openProfileMenuFlow(page, NAVIGATION_HANDLES.SETTINGS_LINK);
      await clickHandleAndExpectUrlFlow(page, NAVIGATION_HANDLES.SETTINGS_LINK, "/settings");
      await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.TABS)).toBeVisible();
    });
  });
}
