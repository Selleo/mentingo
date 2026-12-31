import type { CSP_DIRECTIVES } from "./content-security-policy.constants";

export type CspDirectiveName = (typeof CSP_DIRECTIVES)[keyof typeof CSP_DIRECTIVES];

export type CspDirectives = Record<CspDirectiveName, string[]>;

/** Sources that differ per tenant; resolved from the tenant record and the tenant's secrets. */
export type CspTenantSources = {
  tenantOrigin: string | null;
  videoCdnOrigin: string | null;
  liveMeetingOrigins: string[];
};

/** Sources fixed when the web app is built; forwarded by nginx with each policy request. */
export type CspBuildSources = {
  scriptHashes: string[];
  apiOrigin: string | null;
  monitoringOrigin: string | null;
  analyticsOrigins: string[];
};
