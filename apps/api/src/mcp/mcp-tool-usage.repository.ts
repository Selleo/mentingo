import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB } from "src/storage/db/db.providers";
import { mcpToolUsageDays } from "src/storage/schema";

@Injectable()
export class McpToolUsageRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async incrementDailyToolCalls(userId: string, usageDate: string): Promise<void> {
    await this.db
      .insert(mcpToolUsageDays)
      .values({ userId, usageDate, toolCallCount: 1 })
      .onConflictDoUpdate({
        target: [mcpToolUsageDays.tenantId, mcpToolUsageDays.userId, mcpToolUsageDays.usageDate],
        set: {
          toolCallCount: sql`${mcpToolUsageDays.toolCallCount} + 1`,
          updatedAt: sql`now()`,
        },
      });
  }
}
