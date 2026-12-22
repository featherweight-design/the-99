import type { MetadataRoute } from "next";
import { siteOrigin } from "../lib/public/site-origin";

/**
 * `/robots.txt` (Sentry THE-99-1: its absence was a dotted 404 on every crawl). Everything a crawler
 * can reach signed out is fair to index, the public card and commander pages above all; an invite, a friend link or
 * a public deck link is one person's, and the API is no page. No crawler is named: every AI search bot
 * (OAI-SearchBot, Claude-SearchBot, PerplexityBot) and training bot reads the `*` rule, on purpose (Hugh, 2026-12-22). The
 * sitemap line needs a full address, so it is left out where the deployment has no domain (a local server). It
 * is written at build, so it stands while the public pages are off and `/sitemap.xml` answers 404.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin()?.origin;
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/join/", "/friend/", "/d/"] },
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
