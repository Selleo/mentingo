import { faker } from "@faker-js/faker";
import { AI_CONVERSATION_SOURCES, ASSISTANT_MESSAGE_ROLES } from "@repo/shared";
import { Factory } from "fishery";

import { assistantMessages, assistantThreads } from "src/storage/schema";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type AssistantConversationTest = Omit<InferInsertModel<typeof assistantThreads>, "tenantId">;

type AssistantConversationTransientParams = {
  userMessageCount: number;
  assistantMessageCount: number;
};

class AssistantConversationFactory extends Factory<
  AssistantConversationTest,
  AssistantConversationTransientParams,
  InferSelectModel<typeof assistantThreads>
> {
  /** Adds messages written by the user and replies from the assistant to the thread. */
  withMessages({ fromUser, fromAssistant = 0 }: { fromUser: number; fromAssistant?: number }) {
    return this.transient({ userMessageCount: fromUser, assistantMessageCount: fromAssistant });
  }
}

/** Creates an assistant thread with its messages; call `create` inside the tenant's context. */
export const createAssistantConversationFactory = (db: DatabasePg) =>
  AssistantConversationFactory.define(({ onCreate, transientParams }) => {
    onCreate(async (thread) => {
      const [inserted] = await db.insert(assistantThreads).values(thread).returning();
      const { userMessageCount = 0, assistantMessageCount = 0 } = transientParams;
      const messages = [
        ...Array.from({ length: userMessageCount }, () => ASSISTANT_MESSAGE_ROLES.USER),
        ...Array.from({ length: assistantMessageCount }, () => ASSISTANT_MESSAGE_ROLES.ASSISTANT),
      ].map((role) => ({ threadId: inserted.id, role, text: faker.lorem.sentence() }));

      if (messages.length) await db.insert(assistantMessages).values(messages);

      return inserted;
    });

    return {
      id: faker.string.uuid(),
      userId: null,
      source: AI_CONVERSATION_SOURCES.MENTINGO,
      externalThreadKey: faker.string.uuid(),
      externalIntegrationId: faker.string.uuid(),
    };
  });
