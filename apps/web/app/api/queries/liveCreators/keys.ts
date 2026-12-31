import type { LiveCreatorDomain } from "~/modules/LiveCreators/liveCreator.types";

export const sessionKey = (domain: LiveCreatorDomain, id: string) =>
  ["live-creators", domain, id] as const;
export const sourcesKey = (domain: LiveCreatorDomain, id: string) =>
  [...sessionKey(domain, id), "sources"] as const;
export const turnChangesKey = (domain: LiveCreatorDomain, id: string) =>
  [...sessionKey(domain, id), "turn-changes"] as const;
