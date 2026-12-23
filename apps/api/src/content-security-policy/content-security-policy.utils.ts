import { match, P } from "ts-pattern";

import { CSP_ORIGIN_PATTERN, CSP_SCRIPT_HASH_PATTERN } from "./content-security-policy.constants";

import type { CspDirectives } from "./content-security-policy.types";

/**
 * Normalizes a URL or bare host to a plain origin, or returns null.
 * Inputs come from tenant-editable secrets and request headers, so URL parsing alone is not
 * enough: it keeps characters such as ";" or "," in hosts, which would split the header.
 */
export function toCspOrigin(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  try {
    const { origin } = new URL(withDefaultScheme(trimmed));

    return CSP_ORIGIN_PATTERN.test(origin) ? origin : null;
  } catch {
    return null;
  }
}

export function toWebSocketOrigin(origin: string): string {
  return origin.replace(/^http/, "ws");
}

export function toHttpOrigin(origin: string): string {
  return origin.replace(/^ws/, "http");
}

export function getFirstHeaderValue(value: string | string[] | undefined): string | undefined {
  return match(value)
    .with(P.array(P.string), ([first]) => first)
    .otherwise((single) => single);
}

/** Keeps only well-formed `'sha256-…'` style tokens from a space-separated header value. */
export function parseScriptHashes(value: string | undefined): string[] {
  return (value ?? "").split(/\s+/).filter((token) => CSP_SCRIPT_HASH_PATTERN.test(token));
}

/** Keeps only plain origins from a space-separated header value. */
export function parseOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(/\s+/)
    .map(toCspOrigin)
    .filter((origin): origin is string => Boolean(origin));
}

export function serializeCspDirectives(directives: CspDirectives): string {
  return Object.entries(directives)
    .map(([name, sources]) => [name, ...new Set(sources)].join(" "))
    .join("; ");
}

function withDefaultScheme(value: string): string {
  return value.includes("://") ? value : `https://${value}`;
}
