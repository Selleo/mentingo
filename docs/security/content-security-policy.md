# Content Security Policy

The web container adds security headers to every page of the web app. They stop other sites from framing the app and, with the full policy on, stop injected scripts from running or sending data to unknown hosts.

SCORM content has its own, stricter policy on its own origin (`apps/api/src/scorm/content/`).

## Two levels

| Level | When                                              | What pages get                                                                                           |
| ----- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Basic | `CSP_API_URL` is not set, or the API can't answer | `frame-ancestors 'self'; object-src 'none'; base-uri 'self'`                                             |
| Full  | `CSP_API_URL` is set on the web container         | The basic rules plus allowlists for scripts, styles, fonts, requests, frames and workers, for one tenant |

Both levels also send `X-Content-Type-Options`, `Referrer-Policy` and, over HTTPS, `Strict-Transport-Security` (one year, without subdomains).

Because of `frame-ancestors 'self'`, other sites can't embed the app in an iframe.

## Turning on the full policy

Set `CSP_API_URL` on the **web** container to the API's origin as that container reaches it, without a path:

```env
CSP_API_URL=http://api:3000
```

- Use a full DNS name or an IP address. nginx looks the name up per request and doesn't apply DNS search domains or read `/etc/hosts`.
- The proxy in front of the container must send `X-Forwarded-Proto`, and `X-Forwarded-Host` if it changes `Host`. The tenant is found from them.
- Try it on a staging environment first, and watch the API log for `CSP violation:` lines.

## How a page gets its policy

1. The web build runs `apps/web/scripts/generate-csp-build-config.mjs`. It writes the hashes of the inline scripts in `index.html` and the origins from `VITE_API_URL`, `VITE_SENTRY_DSN` and `VITE_POSTHOG_HOST`.
2. For each page, nginx asks `GET /api/csp/policy` and passes on those values and the page's host. Cookies are not forwarded.
3. The API finds the tenant and adds its video CDN, live meeting server and file storage. Tenant values are cached for a minute.
4. nginx copies the returned header onto `index.html`. If the request fails, the page is served with the basic policy.

Browsers send violations to `POST /api/csp/report`, which logs them without query strings.

Pages load with either level, so the E2E workflow checks the headers of the built web image with `apps/web/scripts/check-page-security-headers.mjs`, once with the API running and once without it.

## Adding an external service

Add its origin to `apps/api/src/content-security-policy/content-security-policy.constants.ts` and use it in `buildDirectives` in `content-security-policy.service.ts`. The voice detection model's URLs are in `packages/shared/src/constants/voice-detection.ts`, which the web app uses too.

The Vite dev server doesn't send these headers, so check changes in a PR preview or with the web image.
