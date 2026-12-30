import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { transcriptQueryKey } from "~/api/queries/useTranscript";
import { queryClient } from "~/api/queryClient";

import { useGenerateVideoTranscript } from "./useGenerateVideoTranscript";
import { useSaveVideoTranscript } from "./useSaveVideoTranscript";

import type { PropsWithChildren } from "react";

const mocks = vi.hoisted(() => ({ generate: vi.fn(), save: vi.fn() }));
vi.mock("~/api/api-client", () => ({
  ApiClient: {
    api: {
      transcriptControllerGenerateVideoTranscript: mocks.generate,
      transcriptControllerSaveVideoTranscript: mocks.save,
    },
  },
}));

const wrapper = ({ children }: PropsWithChildren) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

describe("video transcript mutations", () => {
  afterEach(() => queryClient.clear());
  it.each(["save", "generate"])(
    "refreshes all views of just the affected video after %s",
    async (action) => {
      const learner = [...transcriptQueryKey("video"), "lesson", false];
      const editor = [...transcriptQueryKey("video"), "articles", true];
      const other = [...transcriptQueryKey("other"), "lesson", false];
      for (const key of [learner, editor, other])
        queryClient.setQueryData(key, { status: "missing" });
      const { result } = renderHook(
        () => ({
          generate: useGenerateVideoTranscript("video"),
          save: useSaveVideoTranscript("video"),
        }),
        { wrapper },
      );
      await act(async () => {
        if (action === "generate") await result.current.generate.mutateAsync();
        else
          await result.current.save.mutateAsync({
            track: {
              source: "manual",
              language: "pl",
              segments: [{ startMs: 0, endMs: 500, text: "Hej" }],
            },
          });
      });
      expect(mocks[action as keyof typeof mocks]).toHaveBeenCalledTimes(1);
      expect(queryClient.getQueryState(learner)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(editor)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false);
    },
  );
});
