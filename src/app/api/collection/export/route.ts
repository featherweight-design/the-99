// The collection export (design handoff `collection_export`, PR 1): the signed-in player's cards and tokens as one CSV.
//   - the reader comes from the Clerk session, never from the request, and every read is rooted in their own
//     rows (`src/lib/collection/export-read.ts`);
//   - a refusal is JSON with a status (401 signed out, 429 over the rule), never an HTML sign-in page, so the
//     client's fetch reads it as refused (`src/proxy.ts` gates /api the same way);
//   - the file STREAMS: Vercel buffers a response only to 4.5 MB, a large collection is more. The token layer is read
//     before the first byte (a failure there is a plain 500); a failure mid-stream errors the stream, so the
//     client's fetch rejects and never saves a file cut short;
//   - `private, no-store`: the file is the reader's own.
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { exportHead, exportLines } from "../../../../lib/collection/export-csv";
import { loadCardPage, loadTokenRows } from "../../../../lib/collection/export-read";
import { enforceHit } from "../../../../lib/rate/observe";
import { tooManyRequests } from "../../../../lib/rate/refuse";
import { reportSurvived } from "../../../../lib/sentry/survived";

export const runtime = "nodejs";
export const maxDuration = 60;

const JSON_HEADERS = { "Content-Type": "application/json", "Cache-Control": "private, no-store" };

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "signed-out" }, { status: 401, headers: JSON_HEADERS });
  const wait = await enforceHit(userId, "collection-export");
  if (wait !== null) return tooManyRequests(wait, JSON_HEADERS);

  let tokenRows: Awaited<ReturnType<typeof loadTokenRows>>;
  try {
    tokenRows = await loadTokenRows(userId);
  } catch (error) {
    reportSurvived("collection.export-tokens", error);
    console.error("collection export: token read failed", error);
    return NextResponse.json({ error: "export-failed" }, { status: 500, headers: JSON_HEADERS });
  }

  const encoder = new TextEncoder();
  let cursor: Awaited<ReturnType<typeof loadCardPage>>["next"] = null;
  let cardsDone = false;
  // A reader who cancels the download while a page is being read: the next enqueue throws, which is them leaving, not a failure.
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(exportHead()));
    },
    async pull(controller) {
      try {
        if (!cardsDone) {
          const page = await loadCardPage(userId, cursor);
          if (cancelled) return;
          controller.enqueue(encoder.encode(exportLines(page.rows)));
          cursor = page.next;
          cardsDone = page.next === null;
          return;
        }
        controller.enqueue(encoder.encode(exportLines(tokenRows.rows)));
        controller.close();
      } catch (error) {
        if (cancelled) return;
        reportSurvived("collection.export-stream", error);
        console.error("collection export: stream failed", error);
        controller.error(error);
      }
    },
    cancel() {
      cancelled = true;
    },
  });

  const date = new Date().toISOString().slice(0, 10);
  return new Response(stream, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="the-99-collection-${date}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...(tokenRows.skipped > 0 ? { "X-Export-Skipped-Tokens": String(tokenRows.skipped) } : {}),
    },
  });
}
