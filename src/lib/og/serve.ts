import { unstable_cache } from "next/cache";
import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import sharp from "sharp";

import { databaseKey } from "../cache/database-key";
import { SCRYFALL_HEADERS } from "../scryfall/http";
import { ogFonts } from "./fonts";

/**
 * How a public page's link-preview image (C2) is drawn, stored and served: the card's and the commander's
 * `opengraph-image.tsx` share it, so both are cached and fall back the same way.
 */
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/** How long a browser or an unfurler may keep the picture. Short, because the URL does not change when the catalog does. */
const CACHE_CONTROL = "public, max-age=3600";

/** What a page's link preview is sent as: `contentType` in each `opengraph-image.tsx`. */
export const OG_IMAGE_TYPE = "image/jpeg";

/**
 * JPEG for a link preview: drawn over card art, a PNG is about 1.2 MB, and WhatsApp asks for under 600 KB (Hugh, 2026-12-29).
 * PNG for the invite email's hand, whose address ends in `.png`.
 */
type ImageFormat = "jpeg" | "png";
const JPEG_QUALITY = 86;

/** How long one of Scryfall's images may take before the preview is drawn without it. */
const ART_TIMEOUT_MS = 8000;

/**
 * One of Scryfall's images as a data URL. Fetched HERE rather than by the renderer, because the renderer draws a box with
 * no image when a fetch fails and says nothing, and that picture would then be stored for a whole catalog generation.
 */
export async function inlineImage(url: string): Promise<string> {
  // Scryfall answers 400 to a request without its User-Agent and an explicit Accept (`SCRYFALL_HEADERS`).
  const res = await fetch(url, { headers: { ...SCRYFALL_HEADERS, Accept: "image/*" }, signal: AbortSignal.timeout(ART_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}`);
  const type = res.headers.get("content-type") ?? "image/jpeg";
  return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
}

async function drawImage(element: ReactElement, size: { width: number; height: number }, format: ImageFormat): Promise<string> {
  const image = new ImageResponse(element, { ...size, fonts: await ogFonts() });
  const drawn = Buffer.from(await image.arrayBuffer());
  const bytes = format === "png" ? drawn : await sharp(drawn).jpeg({ quality: JPEG_QUALITY }).toBuffer();
  return bytes.toString("base64");
}

function respond(base64: string, format: ImageFormat, cacheControl: string = CACHE_CONTROL): Response {
  return new Response(Buffer.from(base64, "base64"), { headers: { "content-type": `image/${format}`, "cache-control": cacheControl } });
}

/**
 * The preview under `key` in the data cache, drawn by `draw(true)` (which inlines the art with `inlineImage`) on a miss. When
 * that throws (Scryfall's image host not answering is the likely failure) `draw(false)`, the artless form, is drawn and
 * served but NOT stored, and sent `no-store` so no browser or shared cache holds it after Scryfall recovers: the next
 * request tries the art again.
 */
export async function servePreview({ key, revalidate, label, draw, size = OG_IMAGE_SIZE, cacheControl = CACHE_CONTROL, format = "jpeg" }: {
  key: string[];
  revalidate: number;
  /** Names the preview in the fallback's warning, e.g. `card image 6ad8011d3471`. */
  label: string;
  draw: (withArt: boolean) => Promise<ReactElement>;
  /** The picture's size: the link preview's by default; the invite email's hand is its own. */
  size?: { width: number; height: number };
  /** How long a client may keep the stored picture; the artless fallback is always `no-store`. */
  cacheControl?: string;
  format?: ImageFormat;
}): Promise<Response> {
  const stored = unstable_cache(async () => drawImage(await draw(true), size, format), [...key, databaseKey()], { revalidate });
  try {
    return respond(await stored(), format, cacheControl);
  } catch (e) {
    console.warn(`[og] ${label} drawn without its art:`, e instanceof Error ? e.message : e);
    return respond(await drawImage(await draw(false), size, format), format, "no-store");
  }
}

/** A live preview (a public deck's) is kept by no client or shared cache: the link can be ended at any time. */
export const LIVE_CACHE_CONTROL = "no-store";

/**
 * A preview drawn per request and never stored (public deck link L5, L10): a public deck's image must stop the moment its
 * link ends, and show the list as it stands, so nothing here goes into the data cache. Falls back artless, as
 * `servePreview` does, when Scryfall does not answer.
 */
export async function serveLivePreview({ label, draw, size = OG_IMAGE_SIZE }: {
  label: string;
  draw: (withArt: boolean) => Promise<ReactElement>;
  size?: { width: number; height: number };
}): Promise<Response> {
  try {
    return respond(await drawImage(await draw(true), size, "jpeg"), "jpeg", LIVE_CACHE_CONTROL);
  } catch (e) {
    console.warn(`[og] ${label} drawn without its art:`, e instanceof Error ? e.message : e);
    return respond(await drawImage(await draw(false), size, "jpeg"), "jpeg", "no-store");
  }
}
