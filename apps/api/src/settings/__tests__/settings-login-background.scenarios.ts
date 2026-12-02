export const STORED_IMAGE_ETAG = '"stored-image-etag"';

export const SETTINGS_IMAGE_CACHE_CONTROL = "public, max-age=86400";

export const LOGIN_BACKGROUND_IMAGE_REQUESTS = [
  {
    description: "streams the image to a browser without a cached copy",
    ifNoneMatch: null,
    expectedStatus: 200,
  },
  {
    description: "confirms a browser's cached copy is still current",
    ifNoneMatch: STORED_IMAGE_ETAG,
    expectedStatus: 304,
  },
] as const;
