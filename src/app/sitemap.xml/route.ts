import { resolveFlags } from "../../lib/flags/snapshot";
import { publicPagesEnabled } from "../../lib/public/flag";
import { siteOrigin } from "../../lib/public/site-origin";
import { readSitemapParts, SITEMAP_HEADERS, sitemapIndexXml } from "../../lib/public/sitemap";

/**
 * `/sitemap.xml`: the index of the public pages' sitemaps (`lib/public/sitemap.ts`). A route rather than Next's `sitemap.ts`,
 * whose `generateSitemaps` writes the parts and no index. Read per request, never prerendered: the build has a stub
 * `DATABASE_URL`. With the public pages off it is a 404, as they are (within five minutes, the CDN's hold). The path has a dot, so the proxy never runs on it.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  if (!publicPagesEnabled(await resolveFlags(null))) return new Response("Not found", { status: 404 });
  const origin = (siteOrigin() ?? new URL(request.url)).origin;
  return new Response(sitemapIndexXml(origin, await readSitemapParts()), { headers: SITEMAP_HEADERS });
}
