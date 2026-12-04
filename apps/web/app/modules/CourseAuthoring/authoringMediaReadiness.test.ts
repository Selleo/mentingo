import { describe, expect, it } from "vitest";

import { mediaApplyBlockers } from "./authoringMediaReadiness";

import type { AssetTaskView, ReviewMediaAsset } from "./courseAuthoring.types";

const image: ReviewMediaAsset = {
  assetId: "image",
  operationId: "lesson-operation",
  altText: "Diagram",
  purpose: "diagram",
  required: true,
};

const imageTask = (status: AssetTaskView["status"]): AssetTaskView => ({
  taskId: "media-task",
  parentTaskId: "lesson-task",
  request: {
    ...image,
    source: { type: "generated", content: "Diagram", visualQuery: "diagram" },
  },
  status,
  revision: null,
  question: null,
  action: null,
  ready: false,
  terminalFailure: false,
});

describe("Apply media readiness", () => {
  it.each([
    ["queued", "mediaInProgress"],
    ["running", "mediaInProgress"],
    ["waiting_dependencies", "mediaInProgress"],
    ["waiting_author", "mediaRetryRequired"],
    ["failed", "mediaFailed"],
    ["stopped", "mediaFailed"],
    ["succeeded", "mediaInvalid"],
  ] as const)("reports %s media as %s", (status, message) => {
    expect(mediaApplyBlockers([image], [imageTask(status)])).toMatchObject([
      { messageKey: `courseAuthoring.errors.${message}` },
    ]);
  });

  it("waits for the task to finish even if the asset record has arrived", () => {
    expect(mediaApplyBlockers([image], [imageTask("running")], [image.assetId])).toHaveLength(1);
    expect(mediaApplyBlockers([image], [imageTask("succeeded")], [image.assetId])).toEqual([]);
  });

  it("allows explicit omission and automatic omission of a failed optional image", () => {
    const optional = { ...image, required: false };
    expect(mediaApplyBlockers([optional], [imageTask("running")], [], [image.assetId])).toEqual([]);
    expect(mediaApplyBlockers([optional], [imageTask("failed")])).toEqual([]);
    expect(mediaApplyBlockers([image], [imageTask("failed")], [], [image.assetId])).toHaveLength(1);
  });
});
