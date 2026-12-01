export type LiveCreatorDomain = "competencies" | "automations";

export type LiveCreatorItem = {
  id: string;
  kind:
    | "category"
    | "competency"
    | "profile"
    | "settings"
    | "automation"
    | "step"
    | "emailTemplate";
  value: Record<string, unknown>;
  operation?: "upsert" | "delete";
  baseRevision?: number;
  dependencies?: string[];
  rationale?: string | null;
  sourceRefs?: string[];
};

export type DraftEdit = { items: LiveCreatorItem[]; removeIds?: string[] };

export type HandoffTurn = { role: "user" | "assistant"; text: string };

export type LiveCreatorSnapshot = {
  sessionId: string;
  actorId: string;
  activeField?: { itemId: string; path: string[] };
  domain: LiveCreatorDomain;
  revision: number;
  sequence: number;
  status: "idle" | "generating" | "failed";
  brief: string;
  items: LiveCreatorItem[];
  changedItemIds?: string[];
  applied?: boolean;
  handoffHistory?: HandoffTurn[];
  turns: {
    mentions?: { ref: string; displayName: string }[];
    kind?: "question" | "message";
    id: string;
    role: "user" | "assistant";
    text: string;
  }[];
};

export type CreatorEvent = {
  sequence: number;
  revision: number;
  type: string;
  item?: LiveCreatorItem;
  itemId?: string;
  fieldPath?: string[];
};
