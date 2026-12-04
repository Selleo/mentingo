import { PDF_PREVIEW_NODE_TYPE, PDF_VIEWER_WIDTH_TOLERANCE_PX } from "./constants";

import type { PdfPreviewAttrs } from "./types";

export const normalizePdfPreviewAttrs = (attrs: {
  src?: string | null;
  name?: string | null;
}): PdfPreviewAttrs => ({
  src: typeof attrs.src === "string" ? attrs.src : null,
  name: typeof attrs.name === "string" ? attrs.name : null,
});

export const getPdfPreviewDataAttributes = (attrs: PdfPreviewAttrs) => ({
  "data-node-type": PDF_PREVIEW_NODE_TYPE,
  "data-src": attrs.src ?? "",
  "data-name": attrs.name ?? "",
});

export const getStableViewerWidth = (previousWidth: number | null, measuredWidth: number) => {
  if (previousWidth === null) return measuredWidth;
  if (Math.abs(measuredWidth - previousWidth) < PDF_VIEWER_WIDTH_TOLERANCE_PX) return previousWidth;

  return measuredWidth;
};
