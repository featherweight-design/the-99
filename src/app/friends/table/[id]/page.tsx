// /friends/table/[id]: a Rule 0 table, read only (plan `2026-10-16-rule-zero.md`, PR 3). The read and every seat from
// `loadTable`, through the viewer's grant; the expired page (L4, H3) from `loadClosedTable`. Not found for a
// table the viewer is not seated at, or whose pod they have left.
//
// Loading is the shell's `LoadingScreen`, and a read that throws is the app's error boundary, as on `/friends`.

import { notFound } from "next/navigation";
import { requireUserId } from "../../../../lib/auth";
import { loadClosedTable, loadTable } from "../../../../lib/social/rule-zero-table";
import { TableLive } from "../../../../components/rule-zero/table-live";
import { TableClosed } from "../../../../components/rule-zero/table-closed";

export default async function TablePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const userId = await requireUserId();
  const { id } = await params;
  // `?from=home` only picks the back row's target (D10 G3); any other value, or none, is ‹ Friends.
  const fromHome = (await searchParams).from === "home";
  const view = await loadTable(userId, id);
  if (view) {
    // The "seated you" notice is marked seen by `TableLive` on mount (`markSeatNoticeSeenAction`), not here: a render is a GET
    // that `router.refresh()` repeats, and it would be awaited before the first byte. This PR has no dismiss path.
    return (
      // Same stretch chain as the closed branch below, so a table that closes in place centers its card as a refresh would.
      <div className="flex w-full flex-1 flex-col">
        <TableLive initial={view} now={new Date()} fromHome={fromHome} />
      </div>
    );
  }
  const closed = await loadClosedTable(userId, id);
  if (!closed) notFound();
  return (
    <div className="flex w-full flex-1 flex-col">
      <TableClosed closed={closed} />
    </div>
  );
}
