import { authoringPollRetry } from "./course-authoring-poll-retry";

describe("authoring event poll retries", () => {
  it.each([
    [404, 0, 60000],
    [404, 1, 300000],
    [404, 2, 1800000],
    [404, 32, 3600000],
    [403, 0, 3600000],
    [401, 0, 3600000],
    [503, 0, 20000],
    [502, 12, 300000],
    [undefined, 1, 40000],
  ])("backs off status %s after %s failures", (status, failures, minimum) => {
    const delay = authoringPollRetry(
      { isAxiosError: true, response: status ? { status } : undefined },
      failures,
    )?.delayMs;
    expect(delay).toBeGreaterThanOrEqual(minimum);
    expect(delay).toBeLessThan(minimum * 1.1);
  });
  it.each(["600", "Thu, 01 Jan 1970 00:10:00 GMT"])("honors Retry-After %s", (header) => {
    jest.useFakeTimers().setSystemTime(0);
    try {
      expect(
        authoringPollRetry(
          { isAxiosError: true, response: { status: 429, headers: { "retry-after": header } } },
          0,
        )?.delayMs,
      ).toBeGreaterThanOrEqual(600000);
    } finally {
      jest.useRealTimers();
    }
  });
  it("keeps local replay failures on the existing schedule", () => {
    expect(authoringPollRetry(new Error("queue unavailable"), 0)).toBeUndefined();
  });
});
