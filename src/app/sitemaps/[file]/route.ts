import { resolveFlags } from "../../../lib/flags/snapshot";
import { publicPagesEnabled } from "../../../lib/public/flag";
import { siteOrigin } from "../../../lib/public/site-origin";
import { parseSitemapFile, readSitemapPaths, SITEMAP_HEADERS, sitemapXml } from "../../../lib/public/sitemap";

/** One part of the sitemap, `/sitemaps/cards-1.xml`, as `/sitemap.xml` names it. An unknown `.xml` name or a page past the end is a 404. */
export const dynamic = "force-dynamic";

const missing = () => new Response("Not found", { status: 404 });

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }): Promise<Response> {
  const part = parseSitemapFile((await params).file);
  if (!part || !publicPagesEnabled(await resolveFlags(null))) return missing();
  const paths = await readSitemapPaths(part);
  if (paths === null) return missing();
  const origin = (siteOrigin() ?? new URL(request.url)).origin;
  return new Response(sitemapXml(origin, paths), { headers: SITEMAP_HEADERS });
}
