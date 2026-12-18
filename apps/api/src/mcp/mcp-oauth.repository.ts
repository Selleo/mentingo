import { randomUUID } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";
import { and, eq, gt, inArray, lte } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB_ADMIN } from "src/storage/db/db.providers";
import { mcpGrantVersions, mcpOAuthRecords } from "src/storage/schema";

// OAuth lookups precede tenant authentication. The caller validates the stored tenant,
// resource and owner before granting access. Bearer keys contain only SHA-256 digests.
@Injectable()
export class McpOAuthRepository {
  constructor(@Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg) {}

  async grantVersion(userId: string): Promise<string | undefined> {
    const [grant] = await this.dbAdmin
      .select({ version: mcpGrantVersions.version })
      .from(mcpGrantVersions)
      .where(eq(mcpGrantVersions.userId, userId));
    return grant?.version;
  }

  // Only consent or direct issuance may create this version. Never recreate it
  // from an access token, refresh token or upload grant.
  async ensureGrantVersion(userId: string): Promise<string> {
    const existing = await this.grantVersion(userId);
    if (existing) return existing;
    await this.dbAdmin
      .insert(mcpGrantVersions)
      .values({ userId, version: randomUUID() })
      .onConflictDoNothing();
    const version = await this.grantVersion(userId);
    if (!version) throw new Error("MCP authorization revoked during issuance");
    return version;
  }

  async revokeUserGrants(userIds: string[]) {
    await this.dbAdmin.delete(mcpGrantVersions).where(inArray(mcpGrantVersions.userId, userIds));
  }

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
    return record ? JSON.stringify(record.payload) : null;
  }

  async del(key: string): Promise<number> {
    // DELETE ... RETURNING lets exactly one concurrent refresh consume the grant.
    const removed = await this.dbAdmin
      .delete(mcpOAuthRecords)
      .where(eq(mcpOAuthRecords.key, key))
      .returning({ key: mcpOAuthRecords.key });
    return removed.length;
  }
}
