import axios, { AxiosError, AxiosHeaders } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";

import { clearLocalSession, useAuthStore } from "~/modules/Auth/authStore";

import { retryWithRefreshedTokens } from "./refreshTokensAndRetry";

import type { ApiErrorResponse, RetryableApiError } from "~/api/types";

const expiredRequest = (url: string): RetryableApiError => {
  const config = { url, headers: new AxiosHeaders() };
  const error = new AxiosError<ApiErrorResponse>("Expired access token", undefined, config);
  return Object.assign(error, { config });
};

describe("retry after token refresh", () => {
  afterEach(clearLocalSession);

  it("shares one refresh and retries each request once", async () => {
    const refreshTokens = vi.fn().mockResolvedValue(undefined);
    const client = axios.create({
      adapter: async (config) => ({
        config,
        status: 200,
        statusText: "OK",
        data: config.url,
        headers: {},
      }),
    });

    const results = await Promise.all([
      retryWithRefreshedTokens(expiredRequest("/first"), client, refreshTokens),
      retryWithRefreshedTokens(expiredRequest("/second"), client, refreshTokens),
    ]);

    expect(refreshTokens).toHaveBeenCalledOnce();
    expect(results.map(({ config, data }) => [config._retry, data])).toEqual([
      [true, "/first"],
      [true, "/second"],
    ]);
  });

  it("clears the local session and rejects the original error if refresh fails", async () => {
    useAuthStore.getState().setLoggedIn(true);
    const refreshTokens = vi.fn().mockRejectedValue(new Error("Session expired"));
    const adapter = vi.fn();
    const client = axios.create({ adapter });
    const error = expiredRequest("/protected");

    await expect(retryWithRefreshedTokens(error, client, refreshTokens)).rejects.toBe(error);
    expect(useAuthStore.getState().isLoggedIn).toBe(false);
    expect(adapter).not.toHaveBeenCalled();
  });
});
