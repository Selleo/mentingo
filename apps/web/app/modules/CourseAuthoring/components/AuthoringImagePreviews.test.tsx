import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import * as assetPreviews from "~/api/queries/useAuthoringAssetPreviewUrls";
import { renderWith } from "~/utils/testUtils";

import { AUTHORING_ASSET_SOURCE_TYPE, AUTHORING_TASK_STATUS } from "../courseAuthoring.constants";

import { ImageLookupContext } from "./AuthoringImageLookup";
import {
  AuthoringImagePreviews,
  completedCoverTaskIds,
  readyPictures,
} from "./AuthoringImagePreviews";

import type { AssetRequestView, AssetTaskView } from "../courseAuthoring.types";

afterEach(() => {
  vi.restoreAllMocks();
});

it("leaves the completed cover to its proposal and preserves explicit previews and retries", () => {
  const cover = {
    taskId: "cover-task",
    ready: true,
    status: AUTHORING_TASK_STATUS.SUCCEEDED,
    request: { assetId: "cover", purpose: "thumbnail" },
  } as AssetTaskView;
  const tasks = [
    cover,
    { ...cover, taskId: "loading", ready: false },
    { ...cover, taskId: "retry", status: AUTHORING_TASK_STATUS.FAILED },
    { ...cover, taskId: "other", request: { ...cover.request, assetId: "other" } },
  ];
  expect(completedCoverTaskIds(tasks, new Set(["cover"]))).toEqual(new Set(["cover-task"]));
  expect(completedCoverTaskIds(tasks, new Set()).size).toBe(0);
  expect(readyPictures([cover], [])).toEqual([cover.request]);
});

it("only enlarges pinned, completed pictures without requiring an answer", async () => {
  const picture = {
    ready: true,
    status: AUTHORING_TASK_STATUS.SUCCEEDED,
    request: { assetId: "photo", altText: "Roof", purpose: "lesson" },
  } as AssetTaskView;
  const pictures = readyPictures(
    [
      picture,
      { ...picture, ready: false },
      { ...picture, status: AUTHORING_TASK_STATUS.SUPERSEDED },
      { ...picture, request: { ...picture.request, purpose: "podcast" } },
      { ...picture, request: { ...picture.request, assetId: "removed" } },
    ],
    ["removed"],
  );
  expect(pictures).toEqual([picture.request]);
  const hook = vi.spyOn(assetPreviews, "useAuthoringAssetPreviewUrls").mockReturnValue({
    urls: { photo: "blob:preview" },
    failedAssetIds: [],
    loadingAssetIds: [],
    isRetrying: false,
    retryFailedPreviews: vi.fn(),
  });
  const user = userEvent.setup();
  renderWith({ withQuery: true }).render(
    <AuthoringImagePreviews
      pictures={pictures}
      preview={{ lessonIds: [], assetIds: ["photo", "unknown"] }}
    />,
  );
  expect(hook).toHaveBeenCalledWith(expect.objectContaining({ assetIds: ["photo"] }));
  await user.click(screen.getByRole("button", { name: "Roof" }));
  expect(await screen.findByRole("dialog")).toBeVisible();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("shows a previously selected upload without a generated asset task", () => {
  const hook = vi.spyOn(assetPreviews, "useAuthoringAssetPreviewUrls").mockReturnValue({
    urls: { picked: "blob:picked" },
    failedAssetIds: [],
    loadingAssetIds: [],
    isRetrying: false,
    retryFailedPreviews: vi.fn(),
  });
  renderWith({ withQuery: true }).render(
    <ImageLookupContext.Provider
      value={{
        course: { courseId: "course", language: "pl", chapters: [] },
        sessionId: "session",
        requests: [],
        web: false,
        upload: vi.fn(),
        sources: [
          {
            id: "picked",
            name: "Roof",
            status: "ready",
            mediaType: "image/png",
            selected: false,
            readableSections: null,
            totalSections: null,
            warning: null,
            sections: [],
          },
        ],
      }}
    >
      <AuthoringImagePreviews
        pictures={[]}
        preview={{ assetIds: [], lessonIds: [], sourceVersionIds: ["picked", "unrelated"] }}
      />
    </ImageLookupContext.Provider>,
  );
  expect(hook).toHaveBeenCalledWith(expect.objectContaining({ assetIds: ["picked"] }));
  expect(screen.getByRole("img", { name: "Roof" })).toHaveAttribute("src", "blob:picked");
});

it("reserves space once and never labels ready chat thumbnails as an image search", () => {
  const pictures: AssetRequestView[] = ["first", "second"].map((assetId) => ({
    assetId,
    operationId: "operation",
    purpose: "lesson",
    altText: assetId,
    required: false,
    source: { type: AUTHORING_ASSET_SOURCE_TYPE.GENERATED, content: "scene", visualQuery: "scene" },
  }));
  const common = { failedAssetIds: [], isRetrying: false, retryFailedPreviews: vi.fn() };
  const hook = vi.spyOn(assetPreviews, "useAuthoringAssetPreviewUrls").mockReturnValue({
    ...common,
    urls: {},
    loadingAssetIds: ["first", "second"],
  });
  const view = renderWith({ withQuery: true }).render(
    <AuthoringImagePreviews pictures={pictures} />,
  );
  expect(screen.getByRole("status")).toHaveAccessibleName(/Loading/);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  hook.mockReturnValue({ ...common, urls: { first: "blob:ready" }, loadingAssetIds: ["second"] });
  view.rerender(<AuthoringImagePreviews pictures={pictures} />);
  expect(screen.getByRole("button", { name: "first" })).toBeEnabled();
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByText(/Looking for images/)).toBeNull();
  hook.mockReturnValue({
    ...common,
    urls: { first: "blob:ready" },
    loadingAssetIds: [],
    failedAssetIds: ["second"],
  });
  view.rerender(<AuthoringImagePreviews pictures={pictures} />);
  expect(screen.getByRole("button", { name: "first" })).toBeEnabled();
  expect(screen.getByRole("status")).toHaveTextContent(/Could not load/);
});
