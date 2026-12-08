import { match } from "ts-pattern";

import { omittedPodcastAssetIds } from "./authoringAssetOmission";
import { AUTHORING_TASK_STATUS } from "./courseAuthoring.constants";

import type { AssetTaskView, ProposalView, ReviewMediaAsset } from "./courseAuthoring.types";

export const reviewMediaAssets = (proposals: ProposalView[]): ReviewMediaAsset[] => [
  ...new Map(
    proposals.flatMap((proposal) =>
      (proposal.assetRequests ?? []).map(
        ({ assetId, operationId, altText, purpose, required }) =>
          [
            `${operationId}:${assetId}`,
            { assetId, operationId, altText, purpose, required },
          ] as const,
      ),
    ),
  ).values(),
];

const mediaBlockerKey = (task: AssetTaskView | undefined, ready: boolean) =>
  match(task?.status)
    .with(
      AUTHORING_TASK_STATUS.QUEUED,
      AUTHORING_TASK_STATUS.RUNNING,
      AUTHORING_TASK_STATUS.WAITING_DEPENDENCIES,
      () => "courseAuthoring.errors.mediaInProgress" as const,
    )
    .with(
      AUTHORING_TASK_STATUS.WAITING_AUTHOR,
      AUTHORING_TASK_STATUS.PAUSED,
      () => "courseAuthoring.errors.mediaRetryRequired" as const,
    )
    .otherwise(() => {
      if (ready) return null;
      if (
        task?.status === AUTHORING_TASK_STATUS.FAILED ||
        task?.status === AUTHORING_TASK_STATUS.STOPPED ||
        task?.status === AUTHORING_TASK_STATUS.SUPERSEDED
      )
        return "courseAuthoring.errors.mediaFailed" as const;
      return "courseAuthoring.errors.mediaInvalid" as const;
    });

export type MediaBlockerKey = NonNullable<ReturnType<typeof mediaBlockerKey>>;

/** Mirror export omission rules and retain the current state of each selected blocker. */
export const mediaApplyBlockers = (
  assets: ReviewMediaAsset[],
  tasks: AssetTaskView[] = [],
  readyAssetIds: string[] = [],
  omittedAssetIds: string[] = [],
) => {
  const taskByAssetId = new Map(tasks.map((task) => [task.request.assetId, task]));
  const ready = new Set(readyAssetIds);
  const omitted = new Set(omittedAssetIds);
  const omittedPodcasts = new Set(omittedPodcastAssetIds(tasks, omittedAssetIds));
  return assets.flatMap((asset) => {
    const task = taskByAssetId.get(asset.assetId);
    if (asset.purpose === "podcast") {
      if (omittedPodcasts.has(asset.assetId)) return [];
    } else if (
      !asset.required &&
      (omitted.has(asset.assetId) ||
        (task?.status === AUTHORING_TASK_STATUS.FAILED && !ready.has(asset.assetId)))
    ) {
      return [];
    }
    const messageKey = mediaBlockerKey(task, ready.has(asset.assetId));
    return messageKey ? [{ asset, task, messageKey }] : [];
  });
};
