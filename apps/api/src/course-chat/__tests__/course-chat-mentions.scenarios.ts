export const MENTION_PLACEMENTS = {
  THREAD: "a new thread",
  REPLY: "a reply",
} as const;

export const MENTION_DELIVERIES = [
  { placement: MENTION_PLACEMENTS.THREAD, content: "Could you check the first chapter?" },
  { placement: MENTION_PLACEMENTS.REPLY, content: "Could you answer this one?" },
] as const;
