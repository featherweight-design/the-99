// The ownership figures of Help me choose's results ("you own 57 of its 99"), one slice of rows a request.
//
// A route rather than a server action because Next runs a page's actions one at a time: a slice takes several seconds to
// count, and every press made meanwhile that is an action itself (a card's details, *Show 12 more*) waited behind it.
// The reader comes from the Clerk session, and `trialFillRows` checks the ids and the query before any read.
import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { trialFillRows } from "../../decks/new/choose/results-actions";
import { validFigureRequest } from "../../../lib/intake/figure-request";
import { enforceHit } from "../../../lib/rate/observe";
import { tooManyRequests } from "../../../lib/rate/refuse";

export const runtime = "nodejs";
/** A slice is up to twelve real fills, as the action it replaced was allowed on the results page. */
export const maxDuration = 120;

const HEADERS = { "Content-Type": "application/json", "Cache-Control": "private, no-store" };
/** A query is 32,000 characters at most (`figure-request.ts`) beside twelve ids; a longer body is refused unparsed. */
const MAX_BODY_BYTES = 64 * 1024;

/** `{ ids: string[], query: string }`, in a body because the query carries the player's words. */
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json(null, { status: 401, headers: HEADERS });
  const wait = await enforceHit(userId, "draw-fields");
  if (wait !== null) return tooManyRequests(wait, HEADERS);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return NextResponse.json(null, { status: 400, headers: HEADERS });
  const text = await req.text().catch(() => "");
  let body: unknown = null;
  if (text.length <= MAX_BODY_BYTES) {
    try {
      body = JSON.parse(text);
    } catch {}
  }
  const asked = validFigureRequest(body);
  if (!asked) return NextResponse.json(null, { status: 400, headers: HEADERS });
  return NextResponse.json({ figures: await trialFillRows(asked.ids, asked.query) }, { headers: HEADERS });
}
