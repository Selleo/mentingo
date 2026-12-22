import { faker } from "@faker-js/faker";
import { Factory } from "fishery";

import { groupUsers } from "src/storage/schema";

import type { DatabasePg, UUIDType } from "src/common";

type GroupMembershipTest = { groupId: UUIDType; userId: UUIDType };

/** Adds a user to an existing group; call `create` inside a tenant context. */
export const createGroupMembershipFactory = (db: DatabasePg) =>
  Factory.define<GroupMembershipTest>(({ onCreate }) => {
    onCreate(async (membership) => {
      await db.insert(groupUsers).values(membership);
      return membership;
    });

    return { groupId: faker.string.uuid(), userId: faker.string.uuid() };
  });
