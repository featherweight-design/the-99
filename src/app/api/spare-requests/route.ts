// The reader's own spare requests for the cards they name (plan `2026-10-22-spare-requests.md`, PR 3a): what the
// Shopping modal and the row marks draw (requested, accepted, declined, no longer spare). Served here, uncached, the
// shape of `GET /api/friend-spares`:
//   - the reader comes from the Clerk session, never from the request;
//   - every id is a card oracle id and a batch is at most MAX_SPARES_BATCH, checked before anything is read;
//   - `loadAskStates` joins the live friendship and names the other side by public id, never a Clerk id;
//   - `loadAcceptedOfferStates` adds the offers the reader said Yes to, as accepted asks (the wanter's side of an offer);
//   - `loadTradeMarks` adds the live trades carrying those cards to the reader (Shopping marks addendum), the same way;
//   - `private, no-store`, because the answer is this reader's and their friends' data.
import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { MAX_SPARES_BATCH } from "../../../lib/social/client-rules";
import { isUuid } from "../../../lib/social/rules";
import { loadAcceptedOfferStates } from "../../../lib/social/spare-offers";
import { loadAskStates } from "../../../lib/social/spare-requests";
import { loadTradeMarks } from "../../../lib/social/trade-reads";
import { requestFlags } from "../../../lib/flags/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Content-Type": "application/json", "Cache-Control": "private, no-store" };

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json(null, { status: 401, headers: HEADERS });
  const env = await requestFlags(userId);
  const ids = (req.nextUrl.searchParams.get("ids") ?? "").split(",").filter(Boolean);
  if (ids.length === 0 || ids.length > MAX_SPARES_BATCH || !ids.every(isUuid)) {
    return NextResponse.json(null, { status: 400, headers: HEADERS });
  }
  // The loader re-checks the batch; null there is the same refusal.
  const [asked, offers, trades] = await Promise.all([loadAskStates(userId, ids, env), loadAcceptedOfferStates(userId, ids), loadTradeMarks(userId, ids)]);
  if (asked === null || trades === null) return NextResponse.json(null, { status: 400, headers: HEADERS });
  // An offer the reader accepted reads as an accepted ask: every surface that draws Accepted from `asks` then agrees.
  return NextResponse.json({ asks: [...asked, ...offers], trades }, { headers: HEADERS });
}
