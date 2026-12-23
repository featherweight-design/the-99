import { NextResponse, type NextRequest } from "next/server";
import { captureServerError } from "../../../lib/sentry/capture";
import { markOptions, markValue, parseMark, parseSlug, SOURCE_COOKIE } from "../../../lib/source-links/rule";
import { sourceLinkExists } from "../../../lib/source-links/store";

export const dynamic = "force-dynamic";

/**
 * `/from/<slug>` (open sign-up, board Links): remembers the link for 30 days and opens the home page. A mistyped ending, or a
 * read that fails, opens it all the same and leaves any link the browser already remembers. Nothing is counted here, so a
 * preview or a crawler counts nothing: the page counts (`/api/source-link`).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const home = new NextResponse(null, { status: 307, headers: { Location: "/", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  const slug = parseSlug((await params).slug);
  if (slug === null) return home;
  const now = new Date();
  // The same link again is the same visit.
  if (parseMark(request.cookies.get(SOURCE_COOKIE)?.value, now)?.slug === slug) return home;
  try {
    if (await sourceLinkExists(slug)) home.cookies.set(SOURCE_COOKIE, markValue({ slug, at: now, counted: false }), markOptions());
  } catch (error) {
    captureServerError("source-link:open", error);
  }
  return home;
}
