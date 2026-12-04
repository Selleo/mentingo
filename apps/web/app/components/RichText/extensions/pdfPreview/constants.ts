export const PDF_PREVIEW_NODE_TYPE = "pdf-preview";

export const PDF_VIEWER_ACTION = {
  RESET: "reset",
  DOCUMENT_LOADED: "documentLoaded",
  REQUEST_PAGE_CHANGE: "requestPageChange",
  PRELOAD_SUCCESS: "preloadSuccess",
  PRELOAD_ERROR: "preloadError",
} as const;

export const PDF_WORKER_CACHE_VERSION = "2";

export const PDF_DOCUMENT_OPTIONS = {
  maxImageSize: 50_000_000,
  canvasMaxAreaInBytes: 4096 * 4096 * 4,
};

export const PDF_MAX_DEVICE_PIXEL_RATIO = 2;

export const PDF_VIEWER_WIDTH_TOLERANCE_PX = 24;
