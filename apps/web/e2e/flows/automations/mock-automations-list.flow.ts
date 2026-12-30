import type { Page } from "@playwright/test";
import type { AutomationDto } from "@repo/shared";

export const mockAutomationsListFlow = (page: Page, automations: AutomationDto[]) =>
  page.route(
    (url) => url.pathname === "/api/automations",
    (route) =>
      route.fulfill({
        json: {
          data: automations,
          pagination: { totalItems: automations.length, page: 1, perPage: 10 },
        },
      }),
  );
