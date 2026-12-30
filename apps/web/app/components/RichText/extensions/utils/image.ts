import { safeEmbedUrl } from "./embedUrl";
import { extractResourceIdFromUrl } from "./resourceNode";

export const IMAGE_NODE_TYPE = "image" as const;

export type ImageEmbedAttrs = {
  src: string | null;
  alt: string | null;
  resourceId: string | null;
  assetId?: string | null;
  credit?: string | null;
};

type ImageEmbedAttrsInput = {
  src?: string | null;
  alt?: string | null;
  resourceId?: string | null;
  assetId?: string | null;
  credit?: string | null;
};

export const normalizeImageEmbedAttributes = (attrs: ImageEmbedAttrsInput): ImageEmbedAttrs => {
  const src = safeEmbedUrl(attrs.src, true) ?? "";
  const alt = typeof attrs.alt === "string" ? attrs.alt : null;
  const resourceId =
    typeof attrs.resourceId === "string" && attrs.resourceId.trim()
      ? attrs.resourceId.trim()
      : extractResourceIdFromUrl(src);

  return {
    src: src || null,
    alt,
    resourceId,
    ...(typeof attrs.credit === "string" && parseCredit(attrs.credit)
      ? { credit: attrs.credit }
      : {}),
    ...(attrs.assetId ? { assetId: attrs.assetId } : {}),
  };
};

export const getImageEmbedAttrsFromElement = (element: HTMLElement): ImageEmbedAttrs | false => {
  const nodeType = element.getAttribute("data-node-type") ?? null;

  if (nodeType !== IMAGE_NODE_TYPE) return false;

  const src = element.getAttribute("data-src");

  const assetId = element.getAttribute("data-authoring-asset-id");
  if (!src && !assetId) return false;

  return normalizeImageEmbedAttributes({
    src,
    credit: element.getAttribute("data-commons-credit"),
    assetId,
    alt: element.getAttribute("data-alt") ?? null,
    resourceId: element.getAttribute("data-resource-id") ?? null,
  });
};

/** Only numeric layout information and an exact Commons page ID may reach the viewer. */
export function parseCredit(value: unknown) {
  if (typeof value !== "string" || !/^([1-9]\d{0,10})-\d{3,4}-\d{1,4}-\d{3,4}$/.test(value)) return;
  const [page, width, height, total] = value.split("-").map(Number);
  if (
    width < 800 ||
    width > 1800 ||
    height < 1 ||
    height > 1800 ||
    total <= height ||
    total - height > Math.ceil(width / 34) * 36
  )
    return;
  return { page, width, height, total };
}
