import { maxBy } from "lodash-es";

import type { ListPhishingCampaignsResponse } from "~/api/generated-api";

export type PhishingCampaign = ListPhishingCampaignsResponse["data"][number];

export const getLatestCampaign = (campaigns: PhishingCampaign[]) =>
  maxBy(campaigns, ({ createdAt }) => new Date(createdAt).getTime());
