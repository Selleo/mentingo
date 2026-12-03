import type { LiveCreatorDomain } from "./liveCreator.types";
export function creatorSessionPath(
  domain: LiveCreatorDomain,
  sessionId: string,
  targetId?: string | null,
) {
  const params = new URLSearchParams({ creatorSessionId: sessionId });
  if (domain === "automations") return "/admin/automations/" + (targetId ?? "new") + "?" + params;
  params.set("tab", "setup");
  params.set("section", "competencies");
  return "/competencies?" + params;
}
