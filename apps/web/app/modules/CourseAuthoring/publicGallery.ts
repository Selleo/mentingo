import { ApiClient } from "~/api/api-client";

import { creditedFile } from "./commonsImages";

import type { PublicImage } from "./courseAuthoring.types";

export function needsPermission(image: PublicImage) {
  return (image.provider === "Web" || image.provider === "Page") && !image.license;
}

/** The API rechecks the active question and file digest. Openverse also requires matching metadata. */
export async function confirmedOriginal(
  image: PublicImage,
  courseId: string,
  sessionId: string,
  signal: AbortSignal,
) {
  const manual = needsPermission(image);
  if (
    !manual &&
    (image.provider !== "Openverse" ||
      !image.importId ||
      !image.license ||
      (image.license === "CC BY 4.0" && !image.creator))
  )
    throw new Error("Missing image rights");
  const response = await ApiClient.api.courseAuthoringControllerPreviewAuthoringAsset(
    courseId,
    sessionId,
    image.importId ?? image.assetId,
    { revision: 1 },
    { signal },
  );
  const blob = response.data;
  if (blob.type !== "image/png" || !blob.size || blob.size > 8 * 1024 * 1024)
    throw new Error("Invalid image");
  // Older questions and thumbnail-only results have a protected preview but no original.
  if (manual && !image.importId) {
    return new File([blob], "Web-preview-" + image.assetId + ".png", { type: "image/png" });
  }
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
  if (hex !== image.digest) throw new Error("Image changed");
  if (manual) return new File([blob], "Web-" + hex.slice(0, 16) + ".png", { type: "image/png" });
  if (!image.license) throw new Error("Missing image rights");
  return creditedFile(
    {
      title: image.title,
      artist: image.creator ?? "",
      source: image.landing,
      requiresAttribution: image.license === "CC BY 4.0",
      license: image.license,
      link:
        image.license === "CC0"
          ? "https://creativecommons.org/publicdomain/zero/1.0/"
          : "https://creativecommons.org/licenses/by/4.0/",
      openverseDigest: hex,
    },
    blob,
  );
}
