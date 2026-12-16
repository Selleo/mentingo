/** Anonymous Commons requests never receive application cookies, course context or prompts. */
import { z } from "zod";

const api = "https://commons.wikimedia.org/w/api.php";
const maxSize = 8 * 1024 * 1024;
const pageSchema = z.object({
  pageid: z.number().int().positive(),
  title: z.string().startsWith("File:").max(260),
  imagerepository: z.literal("local"),
  imageinfo: z
    .array(
      z.object({
        url: z.string().url(),
        thumburl: z.string().url().optional(),
        sha1: z.string().regex(/^[a-f0-9]{40}$/),
        mime: z.enum(["image/png", "image/jpeg", "image/webp"]),
        size: z.number().positive().max(maxSize),
        width: z.number().int().min(160).max(8192),
        height: z.number().int().min(100).max(8192),
        extmetadata: z.record(z.object({ value: z.unknown() })),
      }),
    )
    .nonempty(),
});

function memberUrl(raw: string) {
  const url = new URL(raw);
  return (
    url.origin === "https://upload.wikimedia.org" &&
    !url.username &&
    !url.password &&
    url.pathname.startsWith("/wikipedia/commons/")
  );
}

function plain(value: string) {
  // Template contents are inert, including remote images in supplied markup.
  const template = document.createElement("template");
  template.innerHTML = value;
  return (template.content.textContent ?? "").replace(/\s+/g, " ").trim();
}

export function eligibleImage(input: unknown) {
  const parsed = pageSchema.safeParse(input);
  if (!parsed.success) return;
  const { pageid, title, imageinfo } = parsed.data;
  const info = imageinfo[0];
  if (!memberUrl(info.url) || info.width * info.height > 20000000) return;
  const meta = (key: string) => String(info.extmetadata[key]?.value ?? "").trim();
  const license = meta("LicenseShortName");
  const link = meta("LicenseUrl").replace(/\/$/, "");
  const artist = plain(meta("Attribution") || meta("Artist"));
  if (
    typeof info.extmetadata.Restrictions?.value !== "string" ||
    meta("Restrictions") ||
    artist.length > 180 ||
    meta("NonFree").toLowerCase() === "true"
  )
    return;
  const accepted =
    (license === "CC BY 4.0" &&
      meta("License") === "cc-by-4.0" &&
      link === "https://creativecommons.org/licenses/by/4.0" &&
      typeof (info.extmetadata.Attribution?.value || info.extmetadata.Artist?.value) === "string" &&
      artist &&
      meta("AttributionRequired") === "true") ||
    (license === "CC0" &&
      meta("License") === "cc-zero" &&
      meta("AttributionRequired") === "false" &&
      link === "https://creativecommons.org/publicdomain/zero/1.0") ||
    (license === "Public domain" &&
      meta("License") === "pd" &&
      !link &&
      meta("Copyrighted").toLowerCase() === "false" &&
      meta("AttributionRequired") === "false");
  if (!accepted) return;
  return {
    pageid,
    requiresAttribution: meta("AttributionRequired") === "true",
    title: title.slice(5),
    artist,
    license,
    link,
    source: "https://commons.wikimedia.org/?curid=" + pageid,
    url: info.url,
    preview: info.thumburl && memberUrl(info.thumburl) ? info.thumburl : info.url,
    sha1: info.sha1,
    size: info.size,
    mime: info.mime,
  };
}

export type CommonsImage = NonNullable<ReturnType<typeof eligibleImage>>;

async function request(url: string, signal: AbortSignal) {
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    signal,
  });
  if (!response.ok) throw new Error("Image source unavailable");
  return response;
}

async function query(params: Record<string, string>, signal: AbortSignal) {
  const search = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    origin: "*",
    prop: "imageinfo",
    iiurlwidth: "320",
    iiprop: "url|extmetadata|sha1|size|mime",
    ...params,
  });
  const response = await request(api + "?" + search.toString(), signal);
  const data = z
    .object({
      error: z.never().optional(),
      query: z.object({ pages: z.array(z.unknown()) }).optional(),
    })
    .parse(await response.json());
  return (data.query?.pages ?? []).flatMap((page) => eligibleImage(page) ?? []);
}

export function wikipediaPage(raw: string) {
  try {
    const url = new URL(raw);
    if (
      url.protocol === "https:" &&
      /^[a-z-]{2,20}\.wikipedia\.org$/.test(url.hostname) &&
      !url.port &&
      !url.username &&
      !url.password &&
      url.pathname.startsWith("/wiki/")
    ) {
      return url.origin + url.pathname;
    }
  } catch {
    return undefined;
  }
}

/** Only Commons-backed images, then independently verify the same bytes in Commons. */
async function articleImages(address: string, signal: AbortSignal) {
  const url = new URL(address);
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    origin: "*",
    titles: decodeURIComponent(url.pathname.slice(6)),
    generator: "images",
    gimlimit: "40",
    prop: "imageinfo",
    iiprop: "sha1",
  });
  const response = await request(url.origin + "/w/api.php?" + params.toString(), signal);
  const pages =
    z
      .object({
        query: z
          .object({
            pages: z.array(
              z.object({
                title: z.string(),
                imagerepository: z.string().optional(),
                imageinfo: z.array(z.object({ sha1: z.string() })).optional(),
              }),
            ),
          })
          .optional(),
      })
      .parse(await response.json()).query?.pages ?? [];
  const originals = new Set(
    pages.flatMap((page) =>
      page.imagerepository === "shared" ? (page.imageinfo?.map((file) => file.sha1) ?? []) : [],
    ),
  );
  if (!originals.size) return [];
  const items = await query(
    {
      titles: pages
        .filter((page) => page.imagerepository === "shared")
        .map((page) => "File:" + page.title.slice(page.title.indexOf(":") + 1))
        .join("|"),
    },
    signal,
  );
  return items.filter((image) => originals.has(image.sha1));
}

/** Resolve pasted Commons file links against the repository. Never fetch the pasted address. */
export function verifyCommonsPages(pageIds: string, signal: AbortSignal) {
  return query({ pageids: pageIds }, signal);
}

export async function searchCommons(term: string, signal: AbortSignal) {
  const value = term.trim();
  if (/^https?:/i.test(value)) {
    const article = wikipediaPage(value);
    if (article) return articleImages(article, signal);
    const url = new URL(value);
    if (url.origin === "https://commons.wikimedia.org" && url.pathname.startsWith("/wiki/File:")) {
      return query({ titles: decodeURIComponent(url.pathname.slice(6)) }, signal);
    }
    if (memberUrl(value)) {
      const parts = url.pathname.split("/");
      const filename = parts.at(parts[3] === "thumb" ? -2 : -1);
      if (filename) return query({ titles: "File:" + decodeURIComponent(filename) }, signal);
    }
    return [];
  }
  return query(
    {
      generator: "search",
      gsrnamespace: "6",
      gsrlimit: "30",
      gsrsearch: value + " filetype:bitmap",
    },
    signal,
  );
}

export async function downloadCommons(image: CommonsImage, signal: AbortSignal) {
  const [fresh] = await query({ pageids: String(image.pageid) }, signal);
  if (
    !fresh ||
    fresh.sha1 !== image.sha1 ||
    fresh.license !== image.license ||
    fresh.requiresAttribution !== image.requiresAttribution ||
    fresh.title !== image.title ||
    fresh.artist !== image.artist ||
    fresh.pageid !== image.pageid ||
    fresh.link !== image.link
  )
    throw new Error("Image rights changed");
  const response = await request(fresh.url, signal);
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Missing file");
  const bytes = new Uint8Array(fresh.size);
  let offset = 0;
  let chunk = await reader.read();
  while (!chunk.done) {
    if (offset + chunk.value.length > bytes.length) {
      await reader.cancel();
      throw new Error("Unexpected size");
    }
    bytes.set(chunk.value, offset);
    offset += chunk.value.length;
    chunk = await reader.read();
  }
  // Commons publishes SHA-1 for file identity. Reject changed bytes before decoding.
  const hash = await crypto.subtle.digest("SHA-1", bytes);
  const hex = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
  if (offset !== bytes.length || hex !== fresh.sha1) throw new Error("Image changed");
  return new Blob([bytes], { type: fresh.mime });
}

/** Keep credit visible after source cleanup, image-only insertion and course export. */
export async function creditedFile(
  image:
    | CommonsImage
    | {
        title: string;
        artist: string;
        source: string;
        requiresAttribution: boolean;
        license: string;
        link: string;
        openverseDigest: string;
      },
  blob: Blob,
) {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    canvas.width = image.requiresAttribution ? Math.max(800, width) : width;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    const font = Math.round(canvas.width / 49) + "px sans-serif";
    ctx.font = font;
    const lines: string[] = [];
    for (const text of image.requiresAttribution
      ? [
          image.title,
          image.artist,
          image.source,
          [image.license, image.link].filter(Boolean).join(" · "),
          "Reformatted for course use",
        ]
      : []) {
      let line = "";
      for (const character of text) {
        if (ctx.measureText(line + character).width > canvas.width - 32) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
      if (line) lines.push(line);
    }
    const step = Math.ceil(canvas.width / 34);
    canvas.height = lines.length ? height + step * (lines.length + 1) : height;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, (canvas.width - width) / 2, 0, width, height);
    ctx.fillStyle = "#1e293b";
    ctx.font = font;
    lines.forEach((line, index) => ctx.fillText(line, 16, height + step * (index + 1)));
    const encoded = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("Encoding failed"))),
        "image/png",
      ),
    );
    if (encoded.size > maxSize) throw new Error("Too large");
    // Keep the entire credited original portable. Core uses the dimensions only as
    // a presentation hint after matching the source version and final PNG size.
    if ("openverseDigest" in image) {
      return new File([encoded], "Openverse-" + image.openverseDigest.slice(0, 16) + ".png", {
        type: "image/png",
      });
    }
    const prefix = image.requiresAttribution
      ? ["CommonsBY4", image.pageid, canvas.width, height, canvas.height].join("-")
      : "Commons-" + image.pageid;
    return new File([encoded], prefix + "-" + image.sha1.slice(0, 12) + ".png", {
      type: "image/png",
    });
  } finally {
    bitmap.close();
  }
}
