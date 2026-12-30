import { ArchiveUsersEvent } from "src/events/user/archive-users.event";
import { UpdateUserEvent } from "src/events/user/update-user.event";

import { McpArchiveHandler } from "./mcp-archive.handler";

const userId = "11111111-1111-4111-8111-111111111111";
const actor = {
  userId,
  tenantId: "22222222-2222-4222-8222-222222222222",
  email: "actor@example.com",
  roleSlugs: [],
  permissions: [],
};

describe("McpArchiveHandler", () => {
  it.each([
    { previouslyArchived: false, archived: true, expected: 1 },
    { previouslyArchived: false, archived: false, expected: 0 },
    { previouslyArchived: true, archived: false, expected: 0 },
    { previouslyArchived: true, archived: true, expected: 0 },
  ])(
    "revokes MCP grants only on archive ($previouslyArchived to $archived)",
    async ({ previouslyArchived, archived, expected }) => {
      const revokeUserGrants = jest.fn();
      const handler = new McpArchiveHandler({ revokeUserGrants } as never);
      await handler.handleOutboxEvent(
        new UpdateUserEvent({
          userId,
          actor,
          previousUserData: { id: userId, archived: previouslyArchived },
          updatedUserData: { id: userId, archived },
        }),
      );
      expect(revokeUserGrants).toHaveBeenCalledTimes(expected);
      if (expected) expect(revokeUserGrants).toHaveBeenCalledWith([userId]);
    },
  );

  it("revokes all accounts in a bulk archive", async () => {
    const revokeUserGrants = jest.fn();
    const handler = new McpArchiveHandler({ revokeUserGrants } as never);
    const userIds = [userId, "33333333-3333-4333-8333-333333333333"];
    await handler.handleOutboxEvent(new ArchiveUsersEvent(userIds));
    expect(revokeUserGrants).toHaveBeenCalledWith(userIds);
  });
});
