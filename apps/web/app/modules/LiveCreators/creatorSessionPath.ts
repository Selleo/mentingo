import type { LiveCreatorDomain } from "./liveCreator.types";
export function creatorSessionPath(
  domain: LiveCreatorDomain,
  sessionId: string,
  targetId?: string | null,
  /** The competencies tab the author is on, so the page around the conversation stays the same. */
  tab?: string | null,
) {
  const params = new URLSearchParams({ creatorSessionId: sessionId });
  if (domain === "automations") return "/admin/automations/" + (targetId ?? "new") + "?" + params;
  if (tab) params.set("tab", tab);
  return "/competencies?" + params;
}
