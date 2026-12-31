/**
 * Checks the security headers nginx sends with a deep-linked page of the running web image.
 * A page loads with status 200 on both policy levels, so only its headers tell them apart.
 *
 * node apps/web/scripts/check-page-security-headers.mjs full <page URL> <tenant origin>
 * node apps/web/scripts/check-page-security-headers.mjs basic <page URL> <tenant origin>
 *
 * See docs/security/content-security-policy.md for the two levels.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import process from "node:process";

const POLICY_LEVELS = { FULL: "full", BASIC: "basic" };
const BASIC_DIRECTIVES = {
  "frame-ancestors": ["'self'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
};
const INLINE_SCRIPT_PATTERN = /<script(?![^>]*\ssrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi;

const parsePolicy = (policy) =>
  Object.fromEntries(
    policy.split(";").map((directive) => {
      const [name, ...sources] = directive.trim().split(/\s+/);
      return [name, sources];
    }),
  );

const getInlineScriptHashes = (html) =>
  [...html.matchAll(INLINE_SCRIPT_PATTERN)].map(
    ([, content]) => `'sha256-${createHash("sha256").update(content, "utf8").digest("base64")}'`,
  );

const assertIncludesSources = (directives, name, expectedSources) => {
  const missingSources = expectedSources.filter((source) => !directives[name]?.includes(source));
  assert.deepEqual(missingSources, [], `${name} lacks sources; got: ${directives[name]}`);
};

const assertFullPolicy = (directives, html, tenantOrigin) => {
  const inlineScriptHashes = getInlineScriptHashes(html);
  assert.ok(inlineScriptHashes.length, "The page has no inline scripts to compare hashes with");

  assertIncludesSources(directives, "script-src", ["'self'", ...inlineScriptHashes]);
  assert.ok(!directives["script-src"].includes("'unsafe-inline'"), "script-src allows any script");
  assertIncludesSources(directives, "connect-src", [
    tenantOrigin,
    tenantOrigin.replace(/^http/, "ws"),
  ]);
};

const [policyLevel, pageUrl, tenantOrigin] = process.argv.slice(2);
assert.ok(Object.values(POLICY_LEVELS).includes(policyLevel), `Unknown level: ${policyLevel}`);

const { host, protocol } = new URL(tenantOrigin);
const response = await fetch(pageUrl, {
  headers: { "X-Forwarded-Host": host, "X-Forwarded-Proto": protocol.replace(":", "") },
});
const html = await response.text();

assert.equal(response.status, 200);
assert.match(response.headers.get("content-type") ?? "", /^text\/html/);
assert.match(html, /<html/i);
assert.equal(response.headers.get("x-content-type-options"), "nosniff");
assert.equal(response.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
assert.equal(
  response.headers.get("strict-transport-security"),
  protocol === "https:" ? "max-age=31536000" : null,
);

const policy = response.headers.get("content-security-policy");
assert.ok(policy, "The page has no Content-Security-Policy");
const directives = parsePolicy(policy);

if (policyLevel === POLICY_LEVELS.FULL) {
  for (const [name, sources] of Object.entries(BASIC_DIRECTIVES)) {
    assert.deepEqual(directives[name], sources);
  }
  assertFullPolicy(directives, html, tenantOrigin);
} else {
  assert.deepEqual(directives, BASIC_DIRECTIVES);
}

console.info(`${pageUrl} has the ${policyLevel} policy: ${policy}`);
