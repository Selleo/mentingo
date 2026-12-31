import { Injectable, Logger } from "@nestjs/common";
import { VOICE_DETECTION_ASSET_URLS } from "@repo/shared";
import { match, P } from "ts-pattern";

import { BunnyStreamService } from "src/bunny/bunnyStream.service";
import { EnvService } from "src/env/services/env.service";
import { S3Service } from "src/s3/s3.service";
import { findScormContentOrigin } from "src/scorm/content/scorm-content.config";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import { TenantResolverService } from "src/storage/db/tenant-resolver.service";

import {
  CSP_BUILD_HEADERS,
  CSP_DIRECTIVES,
  CSP_FONT_FILE_ORIGINS,
  CSP_FONT_STYLESHEET_ORIGINS,
  CSP_KEYWORDS,
  CSP_LIVE_MEETING_CLOUD_DOMAIN,
  CSP_LIVE_MEETING_CLOUD_ORIGINS,
  CSP_PATHS,
  CSP_PAYMENT_CONNECT_ORIGINS,
  CSP_PAYMENT_SCRIPT_ORIGINS,
  CSP_TENANT_SOURCES_CACHE_TTL_MS,
  CSP_TUTORIAL_VIDEO_ORIGINS,
  CSP_VIDEO_EMBED_LOOKUP_SOURCES,
  CSP_VIDEO_EMBED_SCRIPT_SOURCES,
  CSP_VIDEO_UPLOAD_ORIGINS,
} from "./content-security-policy.constants";
import {
  getFirstHeaderValue,
  parseOrigins,
  parseScriptHashes,
  serializeCspDirectives,
  toCspOrigin,
  toHttpOrigin,
  toWebSocketOrigin,
} from "./content-security-policy.utils";

import type {
  CspBuildSources,
  CspDirectives,
  CspTenantSources,
} from "./content-security-policy.types";
import type { CspReportBody, CspViolation } from "./schemas/csp-report.schema";
import type { Request } from "express";

const BASE_TENANT_SOURCES: CspTenantSources = {
  tenantOrigin: null,
  videoCdnOrigin: null,
  liveMeetingOrigins: [],
};

@Injectable()
export class ContentSecurityPolicyService {
  private readonly logger = new Logger(ContentSecurityPolicyService.name);
  private readonly tenantSourcesCache = new Map<
    string,
    { sources: CspTenantSources; expiresAt: number }
  >();

  constructor(
    private readonly tenantResolverService: TenantResolverService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly envService: EnvService,
    private readonly bunnyStreamService: BunnyStreamService,
    private readonly s3Service: S3Service,
  ) {}

  /**
   * Builds the policy for the web app page served on the host the request names.
   * Unknown hosts get the base policy without tenant sources, so a page never goes out without one.
   */
  async buildPolicyForPageRequest(request: Request): Promise<string> {
    const tenantSources = await this.getTenantSources(request);
    const buildSources = this.getBuildSources(request);

    return serializeCspDirectives(this.buildDirectives(tenantSources, buildSources));
  }

  /** Logs violation reports on one line each, without query strings that can carry signed URL tokens. */
  logViolationReport(report: CspReportBody) {
    const violations = match(report)
      .with(P.array(), (batch) => batch.map((entry) => entry.body))
      .otherwise((legacyReport) => [legacyReport["csp-report"]]);

    for (const violation of violations) {
      this.logger.warn(this.describeViolation(violation));
    }
  }

  private buildDirectives(tenant: CspTenantSources, build: CspBuildSources): CspDirectives {
    const { SELF, NONE, UNSAFE_INLINE, WASM_UNSAFE_EVAL, DATA, BLOB, HTTPS } = CSP_KEYWORDS;
    const voiceDetectionSources = Object.values(VOICE_DETECTION_ASSET_URLS);
    const storageOrigin = toCspOrigin(this.s3Service.getPublicOrigin());
    const fileOrigins = this.compact([storageOrigin, tenant.videoCdnOrigin]);
    const pageOrigins = this.compact([tenant.tenantOrigin, build.apiOrigin]);

    return {
      [CSP_DIRECTIVES.DEFAULT_SRC]: [SELF],
      // Voice detection runs a WebAssembly model; the keyword allows only that, not eval().
      [CSP_DIRECTIVES.SCRIPT_SRC]: [
        SELF,
        WASM_UNSAFE_EVAL,
        ...build.scriptHashes,
        ...build.analyticsOrigins,
        ...voiceDetectionSources,
        ...CSP_VIDEO_EMBED_SCRIPT_SOURCES,
        ...CSP_PAYMENT_SCRIPT_ORIGINS,
      ],
      // Radix, video.js and the rich text editor inject <style> elements at runtime.
      [CSP_DIRECTIVES.STYLE_SRC]: [SELF, UNSAFE_INLINE, ...CSP_FONT_STYLESHEET_ORIGINS],
      // Rich text content and course media may point at any HTTPS image or video host.
      [CSP_DIRECTIVES.IMG_SRC]: [SELF, DATA, BLOB, HTTPS, ...fileOrigins],
      [CSP_DIRECTIVES.MEDIA_SRC]: [SELF, DATA, BLOB, HTTPS, ...fileOrigins],
      [CSP_DIRECTIVES.FONT_SRC]: [SELF, DATA, ...CSP_FONT_FILE_ORIGINS],
      // The video player requests captions from blob URLs instead of using <track> elements.
      [CSP_DIRECTIVES.CONNECT_SRC]: [
        SELF,
        BLOB,
        ...pageOrigins,
        ...pageOrigins.map(toWebSocketOrigin),
        ...fileOrigins,
        ...CSP_VIDEO_UPLOAD_ORIGINS,
        ...CSP_TUTORIAL_VIDEO_ORIGINS,
        ...CSP_VIDEO_EMBED_LOOKUP_SOURCES,
        ...CSP_PAYMENT_CONNECT_ORIGINS,
        ...voiceDetectionSources,
        ...this.compact([build.monitoringOrigin]),
        ...build.analyticsOrigins,
        ...tenant.liveMeetingOrigins,
      ],
      // Embed lessons frame any HTTPS page an admin enters.
      [CSP_DIRECTIVES.FRAME_SRC]: [
        SELF,
        BLOB,
        HTTPS,
        ...this.compact([storageOrigin, toCspOrigin(findScormContentOrigin())]),
      ],
      [CSP_DIRECTIVES.WORKER_SRC]: [SELF, BLOB],
      [CSP_DIRECTIVES.OBJECT_SRC]: [NONE],
      [CSP_DIRECTIVES.BASE_URI]: [SELF],
      [CSP_DIRECTIVES.FORM_ACTION]: [SELF],
      [CSP_DIRECTIVES.FRAME_ANCESTORS]: [SELF],
      [CSP_DIRECTIVES.REPORT_URI]: [CSP_PATHS.REPORT_ROUTE],
    };
  }

  private async getTenantSources(request: Request): Promise<CspTenantSources> {
    const tenantId = await this.tenantResolverService.resolveTenantId(request).catch(() => null);
    if (!tenantId) return BASE_TENANT_SOURCES;

    const cached = this.tenantSourcesCache.get(tenantId);
    if (cached && cached.expiresAt > Date.now()) return cached.sources;

    try {
      const sources = await this.tenantDbRunnerService.runWithTenant(tenantId, () =>
        this.loadTenantSources(request),
      );

      this.tenantSourcesCache.set(tenantId, {
        sources,
        expiresAt: Date.now() + CSP_TENANT_SOURCES_CACHE_TTL_MS,
      });

      return sources;
    } catch (error) {
      this.logger.warn(
        `Using the base policy for tenant ${tenantId}: ${
          error instanceof Error ? error.message : error
        }`,
      );
      return BASE_TENANT_SOURCES;
    }
  }

  /** Must run inside the tenant's DB context: the CDN and meeting URLs are per-tenant secrets. */
  private async loadTenantSources(request: Request): Promise<CspTenantSources> {
    const [tenantHost, videoCdnUrl, liveMeetingUrl] = await Promise.all([
      this.tenantResolverService.resolveTenantHost(request),
      this.bunnyStreamService.getCdnUrl(),
      this.envService.getLiveKitUrl(),
    ]);
    const liveMeetingOrigin = toCspOrigin(liveMeetingUrl);

    return {
      tenantOrigin: toCspOrigin(tenantHost),
      videoCdnOrigin: toCspOrigin(videoCdnUrl),
      // The meeting client uses the server's WebSocket and HTTPS endpoints.
      liveMeetingOrigins: liveMeetingOrigin ? this.getLiveMeetingOrigins(liveMeetingOrigin) : [],
    };
  }

  private getLiveMeetingOrigins(origin: string): string[] {
    const ownOrigins = [toWebSocketOrigin(origin), toHttpOrigin(origin)];
    const isCloudHosted = origin.endsWith(CSP_LIVE_MEETING_CLOUD_DOMAIN);

    return isCloudHosted ? [...ownOrigins, ...CSP_LIVE_MEETING_CLOUD_ORIGINS] : ownOrigins;
  }

  private getBuildSources(request: Request): CspBuildSources {
    return {
      scriptHashes: parseScriptHashes(
        getFirstHeaderValue(request.headers[CSP_BUILD_HEADERS.SCRIPT_HASHES]),
      ),
      apiOrigin: toCspOrigin(getFirstHeaderValue(request.headers[CSP_BUILD_HEADERS.API_ORIGIN])),
      monitoringOrigin: toCspOrigin(
        getFirstHeaderValue(request.headers[CSP_BUILD_HEADERS.MONITORING_ORIGIN]),
      ),
      analyticsOrigins: parseOrigins(
        getFirstHeaderValue(request.headers[CSP_BUILD_HEADERS.ANALYTICS_ORIGINS]),
      ),
    };
  }

  private describeViolation(violation: CspViolation): string {
    const directive =
      violation["effective-directive"] ??
      violation.effectiveDirective ??
      violation["violated-directive"];
    const blockedUri = this.stripQuery(violation["blocked-uri"] ?? violation.blockedURL);
    const documentUri = this.stripQuery(violation["document-uri"] ?? violation.documentURL);

    return `CSP violation: ${directive} blocked ${blockedUri} on ${documentUri}`.replace(
      /\s+/g,
      " ",
    );
  }

  private stripQuery(uri: string | undefined): string {
    return uri?.split(/[?#]/)[0] ?? "unknown";
  }

  private compact(values: (string | null)[]): string[] {
    return values.filter((value): value is string => Boolean(value));
  }
}
