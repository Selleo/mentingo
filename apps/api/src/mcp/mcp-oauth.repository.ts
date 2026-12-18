import { Inject, Injectable } from "@nestjs/common";
import { and, eq, gt, lte } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { REDIS_CLIENT, type RedisClient } from "src/redis";
import { DB_ADMIN } from "src/storage/db/db.providers";
import { mcpOAuthRecords } from "src/storage/schema";

// OAuth lookups precede tenant authentication. The caller validates the stored tenant,
// resource and owner before granting access. Bearer keys contain only SHA-256 digests.
@Injectable()
export class McpOAuthRepository {
  constructor(
    @Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg,
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
  ) {}

  async set(key: string, value: string, ttlSeconds: number) {
    const payload: unknown = JSON.parse(value);
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    await this.dbAdmin
      .insert(mcpOAuthRecords)
      .values({ key, payload, expiresAt })
      .onConflictDoUpdate({ target: mcpOAuthRecords.key, set: { payload, expiresAt } });
    await this.dbAdmin.delete(mcpOAuthRecords).where(lte(mcpOAuthRecords.expiresAt, new Date()));
  }

  async get(key: string, renewSeconds?: number): Promise<string | null> {
    const active = and(eq(mcpOAuthRecords.key, key), gt(mcpOAuthRecords.expiresAt, new Date()));
    const fields = { payload: mcpOAuthRecords.payload };
    const [record] = renewSeconds
      ? await this.dbAdmin
          .update(mcpOAuthRecords)
          .set({ expiresAt: new Date(Date.now() + renewSeconds * 1000) })
          .where(active)
          .returning(fields)
      : await this.dbAdmin.select(fields).from(mcpOAuthRecords).where(active);
    if (record) return JSON.stringify(record.payload);

    // Pre-migration tokens live only in Redis until rotation. Promote the client
    // during that exchange so the new grants are independent of Redis.
    const legacy = await this.redis.get(key);
    if (legacy && renewSeconds) await this.set(key, legacy, renewSeconds);
    return legacy;
  }

  async del(key: string): Promise<number> {
    // DELETE ... RETURNING lets exactly one concurrent refresh consume the grant.
    const removed = await this.dbAdmin
      .delete(mcpOAuthRecords)
      .where(eq(mcpOAuthRecords.key, key))
      .returning({ key: mcpOAuthRecords.key });
    return removed.length || this.redis.del(key);
  }
}
