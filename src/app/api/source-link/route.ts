import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { overAnonymousLimit } from "../../../lib/rate/anon";
import { captureServerError } from "../../../lib/sentry/capture";
import { markOptions, markValue, parseMark, SOURCE_COOKIE } from "../../../lib/source-links/rule";
import { claimAccountSource, countSourceVisit } from "../../../lib/source-links/store";

export const dynamic = "force-dynamic";

/**
 * The page's word that a source link's cookie is there (`SourceLinkMark`). Signed out, the visit is counted once. Signed in, the
 * link is saved with the account when the account is newer than the visit, and the cookie goes either way. A route and not a
 * Server Action, whose cookie write would draw the page again. The cookie is `SameSite=Lax`, so another site's POST carries none.
 */
export async function POST(request: NextRequest): Promise<Response> {
  const done = new NextResponse(null, { status: 204 });
  const mark = parseMark(request.cookies.get(SOURCE_COOKIE)?.value, new Date());
  if (!mark) {
    done.cookies.delete(SOURCE_COOKIE);
    return done;
  }
  try {
    const { userId } = await auth();
    if (userId) {
      const user = await currentUser();
      if (user && user.createdAt >= mark.at.getTime()) await claimAccountSource(userId, new Date(user.createdAt), mark.slug);
      done.cookies.delete(SOURCE_COOKIE);
    } else if (!mark.counted) {
      if (!(await overAnonymousLimit(request.headers, "source-visit"))) await countSourceVisit(mark.slug);
      done.cookies.set(SOURCE_COOKIE, markValue({ ...mark, counted: true }), markOptions());
    }
    return done;
  } catch (error) {
    // The cookie stays, so the next page load tries again.
    captureServerError("source-link:mark", error);
    return new NextResponse(null, { status: 500 });
  }
}
