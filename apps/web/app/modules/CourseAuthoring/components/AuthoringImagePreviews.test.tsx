import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import * as assetPreviews from "~/api/queries/useAuthoringAssetPreviewUrls";
import { renderWith } from "~/utils/testUtils";

import { AUTHORING_TASK_STATUS } from "../courseAuthoring.constants";

import { AuthoringImagePreviews, readyPictures } from "./AuthoringImagePreviews";

import type { AssetTaskView } from "../courseAuthoring.types";

afterEach(() => {
  vi.restoreAllMocks();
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
