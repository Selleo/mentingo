import { GLOBAL_SEARCH_MODES } from "@repo/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { useGlobalSearch } from "./useGlobalSearch";

import type { ReactNode } from "react";

const search = vi.hoisted(() => vi.fn());
vi.mock("../api-client", () => ({ ApiClient: { api: { globalSearchControllerSearch: search } } }));

const response = (results: unknown[]) => ({
  data: { data: { results, users: [], groups: [], categories: [], semanticStatus: "pending" } },
});
const video = { lessons: [{ matchedVideo: { startMs: 0, resourceId: "video" } }] };
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

function setup() {
  vi.useFakeTimers();
  const client = new QueryClient();
  return renderHook(
    (searchQuery: string) => useGlobalSearch({ searchQuery, mode: GLOBAL_SEARCH_MODES.HYBRID }),
    {
      initialProps: "Okay libby",
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
}

afterEach(() => {
  vi.useRealTimers();
  search.mockReset();
});

it("finds a newly indexed transcript without repeating the hybrid request", async () => {
  search.mockResolvedValueOnce(response([])).mockResolvedValue(response([video]));
  const view = setup();
  await advance(10);
  expect(view.result.current.data?.results).toEqual([]);
  await advance(16000);
  expect(view.result.current.data?.results).toEqual([video]);
  await advance(70000);
  expect(search.mock.calls.map(([params]) => params.mode)).toEqual(["hybrid", "keyword"]);
  view.unmount();
});

it("cancels checks on query change and refreshes a previous miss immediately", async () => {
  search.mockResolvedValueOnce(response([])).mockResolvedValue(response([video]));
  const view = setup();
  await advance(10);
  view.rerender("different");
  await advance(10);
  view.rerender("Okay libby");
  await advance(10);
  expect(view.result.current.data?.results).toEqual([video]);
  await advance(70000);
  expect(search).toHaveBeenCalledTimes(3);
  view.unmount();
});

it("stops checking after one indexing cycle", async () => {
  search.mockResolvedValue(response([]));
  const view = setup();
  await advance(10);
  await advance(120000);
  expect(search).toHaveBeenCalledTimes(4);
  view.unmount();
});
