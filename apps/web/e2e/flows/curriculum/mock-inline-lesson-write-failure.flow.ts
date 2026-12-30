import type { Page } from "@playwright/test";

/** Simulate a temporary outage for writes only. All reads and the eventual retry use the API. */
export async function mockInlineLessonWriteFailureFlow(page: Page) {
  const pattern = "**/api/lesson/*/inline-content";
  await page.route(pattern, async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    await route.fulfill({ status: 503, json: { message: "Service unavailable" } });
  });
  return () => page.unroute(pattern);
}
