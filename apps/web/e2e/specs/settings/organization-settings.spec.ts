import { SYSTEM_ROLE_SLUGS } from "@repo/shared";

import { USER_ROLE } from "~/config/userRoles";

import { MFA_PAGE_HANDLES, REGISTER_PAGE_HANDLES } from "../../data/auth/handles";
import { PRICE_INPUT_HANDLES } from "../../data/common/handles";
import { COURSE_PRICING_HANDLES, COURSE_TAB_VALUES } from "../../data/courses/handles";
import { SETTINGS_PAGE_HANDLES } from "../../data/settings/handles";
import { TEST_PASSWORD } from "../../data/test-data/credentials.data";
import { login } from "../../fixtures/auth.actions";
import { expect, test } from "../../fixtures/test.fixture";
import { openRegisterPageFlow } from "../../flows/auth/open-register-page.flow";
import {
  openCourseOverviewSettingsFlow,
  selectCourseOverviewSettingsTabFlow,
} from "../../flows/courses/open-course-overview-settings.flow";
import { mockStripeEnabledFlow } from "../../flows/settings/mock-settings-env.flow";
import { openLoginMethodsSettingsFlow } from "../../flows/settings/open-login-methods-settings.flow";
import { openOrganizationSettingsFlow } from "../../flows/settings/open-organization-settings.flow";
import { saveMfaEnforcementFlow } from "../../flows/settings/save-mfa-enforcement.flow";
import { toggleMfaEnforcementRoleFlow } from "../../flows/settings/toggle-mfa-enforcement-role.flow";
import { getGlobalSettings, getMfaEnforcedRoles } from "../../utils/global-settings";

test("admin enforces MFA for a role and a user of that role must enroll on login", async ({
  apiClient,
  cleanup,
  createWorkspacePage,
  factories,
  withWorkerPage,
}) => {
  let studentEmail = "";

  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const userFactory = factories.createUserFactory();
    const student = await userFactory.register({ password: TEST_PASSWORD });
    studentEmail = student.email;
    cleanup.add(() => userFactory.delete(student.id));

    const originalRoles = await getMfaEnforcedRoles(apiClient);
    cleanup.add(async () => {
      await apiClient.api.settingsControllerUpdateMfaEnforcedRoles(originalRoles);
    });

    await apiClient.api.settingsControllerUpdateMfaEnforcedRoles({
      student: false,
      content_creator: false,
      trainer: false,
      group_manager: false,
    });

    await openLoginMethodsSettingsFlow(page);
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.MFA_ENFORCEMENT_SAVE)).toBeDisabled();

    for (const role of [
      USER_ROLE.student,
      USER_ROLE.contentCreator,
      SYSTEM_ROLE_SLUGS.TRAINER,
      SYSTEM_ROLE_SLUGS.GROUP_MANAGER,
    ]) {
      await toggleMfaEnforcementRoleFlow(page, role);
    }
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.MFA_ENFORCEMENT_SAVE)).toBeEnabled();
    await saveMfaEnforcementFlow(page);

    // The admin role, which was not toggled, keeps its original setting.
    await expect
      .poll(() => getMfaEnforcedRoles(apiClient))
      .toEqual({
        admin: originalRoles.admin,
        student: true,
        content_creator: true,
        trainer: true,
        group_manager: true,
      });
  });

  const visitor = await createWorkspacePage();
  cleanup.add(() => visitor.context.close());

  await login(visitor.page, studentEmail, TEST_PASSWORD);
  await expect(visitor.page).toHaveURL("/auth/mfa");
  await expect(visitor.page.getByTestId(MFA_PAGE_HANDLES.SECRET)).toBeVisible();
});

test("organization settings no longer expose email trigger switches", async ({
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    await openOrganizationSettingsFlow(page);
    await expect(page.getByTestId(SETTINGS_PAGE_HANDLES.USER_EMAIL_TRIGGERS_CARD)).toHaveCount(0);
  });
});

test("admin changes the default course currency and a new course is priced in it", async ({
  apiClient,
  cleanup,
  factories,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const originalSettings = await getGlobalSettings(apiClient);
    const targetCurrency = originalSettings.defaultCourseCurrency === "pln" ? "eur" : "pln";

    cleanup.add(async () => {
      await apiClient.api.settingsControllerUpdateDefaultCourseCurrency({
        defaultCourseCurrency: originalSettings.defaultCourseCurrency,
      });
    });

    await mockStripeEnabledFlow(page);
    await openOrganizationSettingsFlow(page);

    await page.getByTestId(SETTINGS_PAGE_HANDLES.DEFAULT_CURRENCY_SELECT).click();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.defaultCurrencyOption(targetCurrency)).click();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.DEFAULT_CURRENCY_SAVE).click();

    await expect
      .poll(async () => (await getGlobalSettings(apiClient)).defaultCourseCurrency)
      .toBe(targetCurrency);

    const categoryFactory = factories.createCategoryFactory();
    const courseFactory = factories.createCourseFactory();
    const category = await categoryFactory.create(`Currency category ${Date.now()}`);
    cleanup.add(() => categoryFactory.delete(category.id));
    const course = await courseFactory.create({
      title: `currency-course-${Date.now()}`,
      categoryId: category.id,
    });
    cleanup.add(() => courseFactory.delete(course.id));

    await openCourseOverviewSettingsFlow(page, course.id);
    await selectCourseOverviewSettingsTabFlow(page, COURSE_TAB_VALUES.PRICING);
    await page.getByTestId(COURSE_PRICING_HANDLES.PAID_CARD).click();

    await expect(page.getByTestId(PRICE_INPUT_HANDLES.CURRENCY)).toHaveText(targetCurrency);
  });
});

test("admin sets an age limit and visitors must give their birthday to register", async ({
  apiClient,
  cleanup,
  createWorkspacePage,
  withWorkerPage,
}) => {
  await withWorkerPage(USER_ROLE.admin, async ({ page }) => {
    const originalSettings = await getGlobalSettings(apiClient);
    const targetAgeLimit = originalSettings.ageLimit === 13 ? 16 : 13;

    cleanup.add(async () => {
      await apiClient.api.settingsControllerUpdateAgeLimit({ ageLimit: originalSettings.ageLimit });
    });

    const visitor = await createWorkspacePage();
    cleanup.add(() => visitor.context.close());

    await openOrganizationSettingsFlow(page);

    await page.getByTestId(SETTINGS_PAGE_HANDLES.AGE_LIMIT_SELECT).click();
    await page
      .getByTestId(SETTINGS_PAGE_HANDLES.ageLimitOption(JSON.stringify(targetAgeLimit)))
      .click();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.AGE_LIMIT_SAVE).click();

    await expect
      .poll(async () => (await getGlobalSettings(apiClient)).ageLimit)
      .toBe(targetAgeLimit);

    await openRegisterPageFlow(visitor.page);
    await expect(visitor.page.getByTestId(REGISTER_PAGE_HANDLES.BIRTHDAY)).toBeVisible();

    await page.getByTestId(SETTINGS_PAGE_HANDLES.AGE_LIMIT_SELECT).click();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.ageLimitOption("null")).click();
    await page.getByTestId(SETTINGS_PAGE_HANDLES.AGE_LIMIT_SAVE).click();

    await expect.poll(async () => (await getGlobalSettings(apiClient)).ageLimit).toBe(null);

    await openRegisterPageFlow(visitor.page);
    await expect(visitor.page.getByTestId(REGISTER_PAGE_HANDLES.BIRTHDAY)).toHaveCount(0);
  });
});
