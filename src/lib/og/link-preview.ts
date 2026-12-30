import type { Metadata } from "next";

import { landingCopy } from "../copy/landing";
import { publicPagesCopy } from "../copy/public-pages";

/**
 * What a pasted link shows for a page with no picture of its own (Hugh's share link audit, 2026-12-29). Two fixed files under
 * `public/link-preview/`: `home.jpg` for the app itself, `invite.jpg` (the same picture with the call for testers) for a
 * community's or a shop's code. JPEG, because WhatsApp asks for a picture under 600 KB. A card, a commander and a public
 * deck draw theirs (`opengraph-image.tsx`).
 */
const SIZE = { width: 1200, height: 630 } as const;
const PICTURES = {
  home: { url: "/link-preview/home.jpg", ...SIZE, alt: publicPagesCopy.linkPreview.homeAlt },
  invite: { url: "/link-preview/invite.jpg", ...SIZE, alt: publicPagesCopy.linkPreview.recruitAlt },
} as const;

/**
 * The Open Graph and Twitter tags for a link. Without a `title`, Next fills each page's own in (`app/layout.tsx`'s default).
 * A page's `openGraph` replaces the layout's whole, so every caller gets the picture and the description again here.
 */
export function linkPreview({ title, url, picture = "home" }: { title?: string; url?: string; picture?: keyof typeof PICTURES } = {}): Pick<Metadata, "openGraph" | "twitter"> {
  const { description } = landingCopy.meta;
  const images = [PICTURES[picture]];
  const words = title === undefined ? {} : { title };
  return {
    openGraph: { ...words, description, ...(url === undefined ? {} : { url }), type: "website", siteName: landingCopy.topBar.wordmarkPhone, images },
    twitter: { card: "summary_large_image", ...words, description, images },
  };
}
