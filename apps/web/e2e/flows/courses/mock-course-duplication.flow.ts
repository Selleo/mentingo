import type { Page } from "@playwright/test";

type MockCourseDuplicationJobInput = {
  jobId: string;
  state: string;
  failedReason: string | null;
};

/**
 * Serves a fixed duplication job status. A stalled or failed copy cannot be produced through the
 * API, so the editor's lock states are reached with a job the backend never ran.
 */
export const mockCourseDuplicationJobFlow = async (
  page: Page,
  { jobId, state, failedReason }: MockCourseDuplicationJobInput,
) => {
  await page.route(`**/api/course/duplication-jobs/${encodeURIComponent(jobId)}`, (route) =>
    route.fulfill({
      contentType: "application/json",
      json: {
        data: { id: jobId, name: "course-duplication", state, attemptsMade: 1, failedReason },
      },
    }),
  );
};
