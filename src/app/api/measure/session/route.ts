import type { NextRequest } from "next/server";
import { measureTicket } from "../../../../lib/measure/account";
import { isMeasureRun } from "../../../../lib/measure/github-token";
import { captureServerError } from "../../../../lib/sentry/capture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Hands the timing job (`.github/workflows/measure-decks.yml`) a sign-in ticket for the timing account. Public in
 * `src/proxy.ts`, because the job calls it with no session; what authorizes it is the identity token GitHub signs for that
 * workflow on main (`isMeasureRun`). It takes no input, so the only account it can answer for is that one.
 */
export async function POST(req: NextRequest) {
  const token = /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  try {
    if (!token || !(await isMeasureRun(token))) return new Response("Unauthorized", { status: 401 });
    return Response.json({ ticket: await measureTicket() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    captureServerError("measure:session", error);
    return new Response("Unavailable", { status: 503 });
  }
}
