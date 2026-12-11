import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCourseQueryKey } from "~/api/queries/useCourse";
import { queryClient } from "~/api/queryClient";

import { useUpdateCourse } from "./useUpdateCourse";

import type { PropsWithChildren } from "react";
import type { GetCourseResponse } from "~/api/generated-api";

const mocks = vi.hoisted(() => ({
  invalidateCourseListData: vi.fn(),
  toast: vi.fn(),
  updateCourse: vi.fn(),
}));

vi.mock("~/api/api-client", () => ({
  ApiClient: { api: { courseControllerUpdateCourse: mocks.updateCourse } },
}));

vi.mock("~/api/utils/invalidateCourseListData", () => ({
  invalidateCourseListData: mocks.invalidateCourseListData,
}));

vi.mock("~/components/ui/use-toast", () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const course = {
  description: "Original description",
  id: "course-1",
  learningOutcomes: ["Original outcome"],
  title: "Original title",
} as GetCourseResponse["data"];
const idOrSlug = "course-slug";
const courseQueryKey = getCourseQueryKey(idOrSlug, "en");
const availabilityQueryKey = [...courseQueryKey, "availability"];

const wrapper = ({ children }: PropsWithChildren) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

const getCachedTitle = () =>
  queryClient.getQueryData<GetCourseResponse>(courseQueryKey)?.data.title;

const getAvailabilityTitle = () =>
  queryClient.getQueryData<GetCourseResponse["data"]>(availabilityQueryKey)?.title;

const createDeferredResponse = () => {
  let resolveResponse: (value: unknown) => void = () => {};
  let rejectResponse: (reason: unknown) => void = () => {};
  const response = new Promise((resolve, reject) => {
    resolveResponse = resolve;
    rejectResponse = reject;
  });

  return { rejectResponse, resolveResponse, response };
};

const updateTitle = () => ({
  courseId: course.id,
  data: { language: "en" as const, title: "New title" },
  courseOverviewCache: { idOrSlug, language: "en" as const },
});

describe("useUpdateCourse inline course page edits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
    queryClient.setDefaultOptions({ mutations: { retry: false } });
    queryClient.setQueryData<GetCourseResponse>(courseQueryKey, { data: course });
    queryClient.setQueryData(availabilityQueryKey, course);
    mocks.invalidateCourseListData.mockResolvedValue(undefined);
  });

  it("shows the new value before the save finishes and does not fetch the course again", async () => {
    const { resolveResponse, response } = createDeferredResponse();
    mocks.updateCourse.mockReturnValue(response);
    const invalidateQueries = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useUpdateCourse(), { wrapper });

    let save: Promise<unknown> = Promise.resolve();
    act(() => {
      save = result.current.mutateAsync(updateTitle());
    });

    await waitFor(() => expect(getCachedTitle()).toBe("New title"));
    expect(getAvailabilityTitle()).toBe("New title");

    await act(async () => {
      resolveResponse({ data: { message: "ok" } });
      await save;
    });

    expect(getCachedTitle()).toBe("New title");
    expect(invalidateQueries).not.toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ["course"] }),
    );
    expect(mocks.toast).toHaveBeenCalledWith({
      description: "adminCourseView.toast.courseUpdatedSuccessfully",
    });

    invalidateQueries.mockRestore();
  });

  it("puts the previous value back and shows an error toast when the save fails", async () => {
    const { rejectResponse, response } = createDeferredResponse();
    mocks.updateCourse.mockReturnValue(response);
    const { result } = renderHook(() => useUpdateCourse(), { wrapper });

    let save: Promise<unknown> = Promise.resolve();
    act(() => {
      save = result.current.mutateAsync(updateTitle());
    });

    await waitFor(() => expect(getCachedTitle()).toBe("New title"));

    await act(async () => {
      rejectResponse(new Error("request failed"));
      await save.catch(() => {});
    });

    expect(getCachedTitle()).toBe("Original title");
    expect(getAvailabilityTitle()).toBe("Original title");
    expect(mocks.toast).toHaveBeenCalledWith({
      description: "request failed",
      variant: "destructive",
    });
  });
});
