import { faker } from "@faker-js/faker";
import { Factory } from "fishery";

import { mcpToolUsageDays } from "src/storage/schema";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type McpToolUsageDayTest = Omit<InferInsertModel<typeof mcpToolUsageDays>, "tenantId">;

/** Stores one user's MCP tool calls for a day; call `create` inside the tenant's context. */
export const createMcpToolUsageDayFactory = (db: DatabasePg) =>
  Factory.define<
    McpToolUsageDayTest,
    Record<string, never>,
    InferSelectModel<typeof mcpToolUsageDays>
  >(({ onCreate }) => {
    onCreate(async (usageDay) => {
      const [inserted] = await db.insert(mcpToolUsageDays).values(usageDay).returning();

      return inserted;
    });

    return {
      id: faker.string.uuid(),
      userId: "",
      usageDate: new Date().toISOString().slice(0, 10),
      toolCallCount: 1,
    };
  });
