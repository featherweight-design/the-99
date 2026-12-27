// /collection/history — every upload and edit of the last 90 days (collection edit §F).
//
// The fourth tab of the place strip. The list is one page of entries at a time, counts only; a
// row's own changes are read when it opens.

import { requireUserId } from "../../../../lib/auth";
import { collectionHistoryAgedOut, listHistory } from "../../../../lib/collection/history";
import { historyShipDate } from "../../../../lib/collection/history-ship";
import { historyReachesBack } from "../../../../lib/collection/history-view";
import { resolveZone } from "../../../../lib/zone/server";
import { isUuid } from "../../../../lib/uuid";
import { HistoryList } from "../../../../components/collection/history-list";
import type { ValueBoxData } from "../../../../components/collection/value-box";
import { readValueBox } from "../../../../lib/collection/value-read";
import { decksStatsCopy } from "../../../../lib/copy/decks-stats";
import { requestFlags } from "../../../../lib/flags/request";
import { captureServerError } from "../../../../lib/sentry/capture";
import { STORE_INFO } from "../../../../lib/stores/info";
import { readerStoreForPage } from "../../../../lib/stores/preference";
import type { Store } from "../../../../lib/stores/rows";

/**
 * The Value box's data (collection value over time, V1–V11): absent when nothing is priced today (V10), the failed line
 * when the read fails, never a failed page.
 */
async function readValue(userId: string, env: NodeJS.ProcessEnv, zone: string, nowMs: number): Promise<ValueBoxData | undefined> {
  let info = STORE_INFO.manapool;
  try {
    const store: Store = await readerStoreForPage(userId);
    info = STORE_INFO[store];
    const read = await readValueBox(userId, store, zone);
    if (read === null) return undefined;
    const age = read.asOf ? decksStatsCopy.worth.age((nowMs - Date.parse(read.asOf)) / 60_000) : null;
    return {
      ok: true,
      store: info,
      age,
      series: read.series,
      marks: read.marks,
      ranges: read.ranges,
      priced: read.pricedCopies,
      copies: read.copies,
    };
  } catch (e: unknown) {
    captureServerError("collection.value", e);
    return { ok: false, store: info };
  }
}

// A function outside the component: the render rules forbid reading the clock inline, and a page
// that is dynamic by its session reads it once per request, which is what is wanted.
async function readClock() {
  return Date.now();
}

export default async function CollectionHistoryPage({ searchParams }: { searchParams: Promise<{ entry?: string | string[] }> }) {
  const userId = await requireUserId();
  const { entry } = await searchParams;
  const focusId = typeof entry === "string" && isUuid(entry) ? entry : undefined;
  // The reader's zone from their `the99_tz` cookie (written by the root layout's `ZoneCookie`), read in the page body, never in a cached function.
  const timeZone = await resolveZone();
  // One clock for the whole render, so "Today" and the 90-day edge cannot disagree.
  const nowMs = await readClock();
  const env = await requestFlags(userId);
  const [{ entries, nextBefore }, agedOut, value] = await Promise.all([
    listHistory(userId),
    collectionHistoryAgedOut(userId),
    readValue(userId, env, timeZone ?? "UTC", nowMs),
  ]);
  const ship = historyShipDate();
  const reachesBack = historyReachesBack(ship, nowMs);
  return (
    <div className="flex flex-col">
      <HistoryList
        // A revert changes the list (an entry reads Reverted, a new one tops it), and the list's own
        // state is seeded from what it is given, so it starts over when the ledger moved.
        key={entries.map((e) => `${e.id}${e.revertedBy ?? ""}`).join(",")}
        initial={entries}
        nextBefore={nextBefore}
        nowMs={nowMs}
        reachesBack={reachesBack}
        agedOut={agedOut}
        ship={ship}
        timeZone={timeZone}
        focusId={focusId}
        value={value}
      />
    </div>
  );
}
