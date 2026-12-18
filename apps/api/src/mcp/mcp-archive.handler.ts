import { Injectable } from "@nestjs/common";

import { ArchiveUsersEvent } from "src/events/user/archive-users.event";
import { UpdateUserEvent } from "src/events/user/update-user.event";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";

import { McpOAuthRepository } from "./mcp-oauth.repository";

import type { OutboxEventsHandlerOf } from "src/outbox/outbox.types";

// The live identity check rejects archived accounts immediately. Invalidate
// their grants as well so restoring the account cannot restore old MCP access.
@Injectable()
@OutboxEventsHandler(ArchiveUsersEvent, UpdateUserEvent)
export class McpArchiveHandler
  implements OutboxEventsHandlerOf<ArchiveUsersEvent | UpdateUserEvent>
{
  constructor(private readonly mcpOAuthRepository: McpOAuthRepository) {}

  async handleOutboxEvent(event: ArchiveUsersEvent | UpdateUserEvent) {
    if ("userIds" in event) {
      await this.mcpOAuthRepository.revokeUserGrants(event.userIds);
      return;
    }
    const { userId, previousUserData, updatedUserData } = event.userUpdateData;
    if (updatedUserData?.archived && !previousUserData?.archived) {
      await this.mcpOAuthRepository.revokeUserGrants([userId]);
    }
  }
}
