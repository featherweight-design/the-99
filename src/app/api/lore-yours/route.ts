import { auth } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { requestFlags } from "../../../lib/flags/request";
import { loreEnabled } from "../../../lib/lore/flag";
import { readLoreYours } from "../../../lib/lore/yours";
import { enforceHit } from "../../../lib/rate/observe";
import { tooManyRequests } from "../../../lib/rate/refuse";

// Pin to Node: the neon-serverless websocket driver does not run on Edge.
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRIVATE = { "Cache-Control": "private, no-store" };

/**
 * The signed-in reader's own lines on a Card of the week piece (Lore readiness clarification 7): `?printing=` is the
 * piece's printing. The public `/lore/[slug]` page is the same for every visitor; its island asks here, and draws nothing
 * when the answer is not a 200 (signed out, the proxy's `auth.protect()` answers a fetch 404 before it arrives; the 401
 * below is the handler not trusting that). Off (`LORE_ENABLED`), a 404 like the page. The reader is the
 * SESSION's, never a parameter. Counted in the `card-detail` rate bucket: the same kind of one-card read.
 */
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json(null, { status: 401, headers: PRIVATE });
  if (!loreEnabled(await requestFlags(userId))) return NextResponse.json(null, { status: 404, headers: PRIVATE });
  const wait = await enforceHit(userId, "card-detail");
  if (wait !== null) return tooManyRequests(wait, PRIVATE);
  const printing = req.nextUrl.searchParams.get("printing") ?? "";
  if (!UUID.test(printing)) return NextResponse.json(null, { status: 404, headers: PRIVATE });
  const yours = await readLoreYours(userId, printing);
  if (!yours) return NextResponse.json(null, { status: 404, headers: PRIVATE });
  return NextResponse.json(yours, { headers: PRIVATE });
}
