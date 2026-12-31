export const CSP_PATHS = {
  CONTROLLER: "csp",
  POLICY: "policy",
  REPORT: "report",
  REPORT_ROUTE: "/api/csp/report",
} as const;

/** Headers the web container's nginx sends with each policy request; their values are known only at web build time. */
export const CSP_BUILD_HEADERS = {
  SCRIPT_HASHES: "x-csp-script-hashes",
  API_ORIGIN: "x-csp-api-origin",
  MONITORING_ORIGIN: "x-csp-monitoring-origin",
  ANALYTICS_ORIGINS: "x-csp-analytics-origins",
} as const;

export const CSP_RESPONSE_HEADERS = {
  POLICY: "Content-Security-Policy",
  CACHE_CONTROL: "Cache-Control",
} as const;

export const CSP_POLICY_CACHE_CONTROL = "no-store";

export const CSP_DIRECTIVES = {
  DEFAULT_SRC: "default-src",
  SCRIPT_SRC: "script-src",
  STYLE_SRC: "style-src",
  IMG_SRC: "img-src",
  MEDIA_SRC: "media-src",
  FONT_SRC: "font-src",
  CONNECT_SRC: "connect-src",
  FRAME_SRC: "frame-src",
  WORKER_SRC: "worker-src",
  OBJECT_SRC: "object-src",
  BASE_URI: "base-uri",
  FORM_ACTION: "form-action",
  FRAME_ANCESTORS: "frame-ancestors",
  REPORT_URI: "report-uri",
} as const;

export const CSP_KEYWORDS = {
  SELF: "'self'",
  NONE: "'none'",
  UNSAFE_INLINE: "'unsafe-inline'",
  WASM_UNSAFE_EVAL: "'wasm-unsafe-eval'",
  DATA: "data:",
  BLOB: "blob:",
  HTTPS: "https:",
} as const;

/** Resumable video uploads go straight from the browser to the video provider's upload host. */
export const CSP_VIDEO_UPLOAD_ORIGINS = ["https://video.bunnycdn.com"];

/**
 * Product tutorials play from the help center's own CDN zone, not the tenant's. The zone is known
 * only from each tutorial's address, and the self-onboarding API accepts any zone of this CDN.
 */
export const CSP_TUTORIAL_VIDEO_ORIGINS = ["https://*.b-cdn.net"];

/** The Vimeo player looks up a video's embed details before it creates the frame. */
export const CSP_VIDEO_EMBED_LOOKUP_SOURCES = ["https://vimeo.com/api/oembed.json"];

/** Payment form scripts and requests; its frames are covered by the HTTPS frame source. */
export const CSP_PAYMENT_SCRIPT_ORIGINS = [
  "https://js.stripe.com",
  "https://*.js.stripe.com",
  "https://checkout.stripe.com",
];
export const CSP_PAYMENT_CONNECT_ORIGINS = [
  "https://api.stripe.com",
  "https://checkout.stripe.com",
];

/** Stylesheets imported by the web app's index.css, and the fonts they load. */
export const CSP_FONT_STYLESHEET_ORIGINS = [
  "https://fonts.googleapis.com",
  "https://use.typekit.net",
  "https://p.typekit.net",
];
export const CSP_FONT_FILE_ORIGINS = ["https://fonts.gstatic.com", "https://use.typekit.net"];

/** LiveKit Cloud redirects meeting clients to regional hosts under the same domain. */
export const CSP_LIVE_MEETING_CLOUD_DOMAIN = ".livekit.cloud";
export const CSP_LIVE_MEETING_CLOUD_ORIGINS = ["wss://*.livekit.cloud", "https://*.livekit.cloud"];

/**
 * The video player loads the YouTube IFrame API, which then loads its widget script.
 * Paths are scoped because other youtube.com endpoints could be used to bypass the policy.
 */
export const CSP_VIDEO_EMBED_SCRIPT_SOURCES = [
  "https://www.youtube.com/iframe_api",
  "https://www.youtube.com/s/player/",
];

/** A plain origin: scheme, DNS host and optional port. Anything else could add or weaken directives. */
export const CSP_ORIGIN_PATTERN = /^(https?|wss?):\/\/[a-z0-9.-]+(:\d{1,5})?$/;

export const CSP_SCRIPT_HASH_PATTERN = /^'sha(256|384|512)-[A-Za-z0-9+/]+={0,2}'$/;

export const CSP_TENANT_SOURCES_CACHE_TTL_MS = 60_000;

export const CSP_REPORT_BODY_LIMIT = "16kb";

/** Browsers send report-uri reports as application/csp-report and Reporting API batches as application/reports+json. */
export const CSP_REPORT_CONTENT_TYPES = [
  "application/csp-report",
  "application/reports+json",
  "application/json",
];

export const CSP_REPORT_MAX_BATCH_SIZE = 50;
