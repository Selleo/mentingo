import { ASSISTANT_MESSAGE_ROLES } from "@repo/shared";
import { asc, desc, sql } from "drizzle-orm";

import { assistantMessages } from "src/storage/schema";

export const ASSISTANT_CREATOR_HANDOFF_MESSAGE_LIMIT = 100;

/** Equal timestamps must preserve the causal user-before-assistant order, independent of UUIDs. */
export function getAssistantMessageOrder(direction: "asc" | "desc") {
  const order = direction === "desc" ? desc : asc;
  const roleOrder = sql<number>`CASE WHEN ${assistantMessages.role} = ${ASSISTANT_MESSAGE_ROLES.USER} THEN 0 ELSE 1 END`;
  return [order(assistantMessages.createdAt), order(roleOrder), order(assistantMessages.id)];
}
