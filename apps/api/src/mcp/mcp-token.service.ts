import { createHash, randomBytes } from "node:crypto";

import { ForbiddenException, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { and, eq, isNull } from "drizzle-orm";

import { SessionService } from "src/auth/session/session.service";
import { DatabasePg } from "src/common";
import { isTenantAccessActive } from "src/common/utils/tenantAccess";
import { SessionRevocationService } from "src/redis";
import { DB_ADMIN } from "src/storage/db/db.providers";
import { credentials, tenants, users } from "src/storage/schema";

import { McpOAuthRepository } from "./mcp-oauth.repository";
import { McpResourceService } from "./mcp-resource.service";
import { isMcpScopeSet } from "./mcp-tool-scope";

import type { McpAccessGrant, McpCredentialOwner, McpToolActor } from "./mcp.types";

const TOKEN_TTL_SECONDS = 60 * 60;

@Injectable()
export class McpTokenService {
  constructor(
    private readonly mcpOAuthRepository: McpOAuthRepository,
    @Inject(DB_ADMIN) private readonly dbAdmin: DatabasePg,
    private readonly resources: McpResourceService,
    private readonly sessionRevocationService: SessionRevocationService,
    private readonly sessionService: SessionService,
  ) {}

  async issue(grant: Omit<McpAccessGrant, "expiresAt">): Promise<string> {
    const sessionVersion = await this.bindGrantVersion(grant);
    const token = randomBytes(32).toString("base64url");
    await this.store(token, { ...grant, sessionVersion });
    return token;
  }

  async store(token: string, grant: Omit<McpAccessGrant, "expiresAt">): Promise<void> {
    if (!isMcpScopeSet(grant.scopes)) throw new Error("Invalid MCP token scope");
    const resource = await this.resources.forTenant(grant.tenantId);
    if (grant.resource !== resource.url) {
      throw new Error("MCP resource does not match the tenant");
    }

    const storedGrant: McpAccessGrant = {
      ...grant,
      expiresAt: Date.now() + TOKEN_TTL_SECONDS * 1000,
    };

    await this.mcpOAuthRepository.set(
      this.key(token),
      JSON.stringify(storedGrant),
      TOKEN_TTL_SECONDS,
    );
  }

  async resolve(token: string, expectedResource?: string): Promise<McpToolActor | null> {
    if (!token || token.length > 256) return null;

    const serialized = await this.mcpOAuthRepository.get(this.key(token));
    if (!serialized) return null;

    let grant: McpAccessGrant;
    try {
      grant = JSON.parse(serialized) as McpAccessGrant;
    } catch {
      return null;
    }

    if (!grant || !isMcpScopeSet(grant.scopes)) return null;
    if (grant.expiresAt <= Date.now() || (expectedResource && grant.resource !== expectedResource))
      return null;
    const resource = await this.resources.forTenant(grant.tenantId);
    if (grant.resource !== resource.url) return null;
    const email = await this.resolveIdentity(grant);
    return email ? { grant, email } : null;
  }

  async bindGrantVersion(owner: McpCredentialOwner): Promise<string> {
    const version = await this.mcpOAuthRepository.ensureGrantVersion(owner.userId);
    await this.sessionRevocationService.assertUserSessionVersion(
      owner.userId,
      owner.sessionVersion,
    );
    return version;
  }

  /**
   * Resolves the email of an MCP credential's owner while the account is active, the credential
   * belongs to their current MCP grant version,
   * and the MFA assurance it was issued with still satisfies their current MFA policy.
   */
  async resolveIdentity({
    userId,
    tenantId,
    sessionVersion,
    mfaVerified,
  }: McpCredentialOwner): Promise<string | null> {
    try {
      if (
        !sessionVersion ||
        (await this.mcpOAuthRepository.grantVersion(userId)) !== sessionVersion
      )
        return null;
      await this.sessionService.assertMfaAssurance({ userId, tenantId, mfaVerified });
      await this.sessionService.assertUserLimitAllowsAccess({ userId, tenantId });
    } catch (error) {
      // A storage outage must not turn into invalid_grant and unlink the client.
      if (error instanceof UnauthorizedException || error instanceof ForbiddenException)
        return null;
      throw error;
    }

    const [identity] = await this.dbAdmin
      .select({
        email: users.email,
        userId: users.id,
        tenantId: users.tenantId,
        tenantStatus: tenants.status,
        tenantAccessEndsAt: tenants.accessEndsAt,
        archived: users.archived,
        requiresPasswordChange: credentials.requiresPasswordChange,
      })
      .from(users)
      .innerJoin(tenants, eq(users.tenantId, tenants.id))
      .leftJoin(
        credentials,
        and(eq(credentials.userId, users.id), eq(credentials.tenantId, users.tenantId)),
      )
      .where(and(eq(users.id, userId), eq(users.tenantId, tenantId), isNull(users.deletedAt)))
      .limit(1);

    if (
      !identity ||
      identity.archived ||
      identity.requiresPasswordChange ||
      !isTenantAccessActive({
        status: identity.tenantStatus,
        accessEndsAt: identity.tenantAccessEndsAt,
      })
    ) {
      return null;
    }

    return identity.email;
  }

  async revoke(token: string): Promise<void> {
    await this.mcpOAuthRepository.del(this.key(token));
  }

  private key(token: string): string {
    const digest = createHash("sha256").update(token).digest("hex");
    return `mcp:access:${digest}`;
  }
}
