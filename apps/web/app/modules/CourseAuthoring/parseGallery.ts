import { z } from "zod";

import type { PublicImage } from "./courseAuthoring.types";

const publicImage = z.object({
  assetId: z.string().uuid(),
  similar: z.string().max(100).optional(),
  title: z.string().max(400),
  provider: z.enum(["Commons", "Openverse", "Page", "Web"]),
  landing: z
    .string()
    .url()
    .max(1600)
    .refine((value) => {
      if (!URL.canParse(value)) return false;
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password && !url.port;
    }),
  pageId: z.number().int().positive().safe().nullish(),
  recommended: z.boolean(),
  importId: z.string().uuid().optional(),
  creator: z.string().max(160).optional(),
  license: z.enum(["CC BY 4.0", "CC0"]).optional(),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
});

/** Only project display fields and opaque handles. Never render provider-supplied image URLs. */
export function parseGallery(value: unknown): PublicImage[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.slice(0, 12).flatMap((raw: unknown) => {
    const row = publicImage.safeParse(raw);
    return row.success ? [row.data] : [];
  });
}
