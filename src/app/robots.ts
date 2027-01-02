import type { MetadataRoute } from "next";
import { siteOrigin } from "../lib/public/site-origin";

const PRIVATE_PATHS = ["/api/", "/join/", "/friend/", "/d/"];
/** The link-preview pictures (`opengraph-image.tsx`), under every card and commander address. */
const PREVIEW_PATHS = ["/card/*/opengraph-image", "/commander/*/opengraph-image"];
const AHREFS_DELAY_SECONDS = 30;

/**
 * `/robots.txt` (Sentry THE-99-1: its absence was a dotted 404 on every crawl). Everything a crawler
 * can reach signed out is fair to index, the public card and commander pages above all; an invite, a friend link or
 * a public deck link is one person's, and the API is no page. Every search engine, AI search bot
 * (OAI-SearchBot, Claude-SearchBot, PerplexityBot) and training bot reads the `*` rule, on purpose (Hugh, 2026-12-22). The
 * one crawler named is AhrefsBot, an SEO tool's (Hugh, 2027-01-02): it asked for every card's link preview once, and the
 * server draws and stores each on its first request, about $16 in a week. It stays off the previews and waits between pages. A crawler obeys
 * only the group that names it, so its group repeats the `*` rule's paths. The
 * sitemap line needs a full address, so it is left out where the deployment has no domain (a local server). It
 * is written at build, so it stands while the public pages are off and `/sitemap.xml` answers 404.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin()?.origin;
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
      { userAgent: "AhrefsBot", allow: "/", disallow: [...PRIVATE_PATHS, ...PREVIEW_PATHS], crawlDelay: AHREFS_DELAY_SECONDS },
    ],
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
