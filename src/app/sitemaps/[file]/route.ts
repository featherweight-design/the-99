import { resolveFlags } from "../../../lib/flags/snapshot";
import { featurePostsEnabled } from "../../../lib/news/flag";
import { livePosts, newsHref } from "../../../lib/news/posts";
import { publicPagesEnabled } from "../../../lib/public/flag";
import { siteOrigin } from "../../../lib/public/site-origin";
import { parseSitemapFile, readSitemapPaths, SITEMAP_HEADERS, sitemapXml } from "../../../lib/public/sitemap";

/** One part of the sitemap, `/sitemaps/cards-1.xml`, as `/sitemap.xml` names it. An unknown `.xml` name or a page past the end is a 404. */
export const dynamic = "force-dynamic";

const missing = () => new Response("Not found", { status: 404 });

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }): Promise<Response> {
  const part = parseSitemapFile((await params).file);
  const env = await resolveFlags(null);
  if (!part || !publicPagesEnabled(env)) return missing();
  const stored = await readSitemapPaths(part);
  if (stored === null) return missing();
  // The feature pages, while they are on for everyone.
  const paths = part.kind === "site" && featurePostsEnabled(env) ? [...stored, "/new", ...livePosts(env).map(newsHref)] : stored;
  const origin = (siteOrigin() ?? new URL(request.url)).origin;
  return new Response(sitemapXml(origin, paths), { headers: SITEMAP_HEADERS });
}
