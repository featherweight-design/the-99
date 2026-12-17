if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
import * as React from "react";
import { createRoot } from "react-dom/client";
import { NavRail, MobileHeader, TabBar } from "@/components/shell/nav";
import { CollectionPlaceHead } from "@/components/collection/collection-place-head";
import { HistoryList } from "@/components/collection/history-list";
import { ZoneProvider } from "@/components/zone-context";
import { TargetsProvider } from "@/components/discovery/targets-provider";
import * as VB from "@/components/collection/value-box";

const FIX: any = (window as any).FIX;
const S: string = FIX.state ?? "rest";
const PROP: boolean = !!FIX.prop;
const STORE = { id: "manapool", name: "Mana Pool", figure: "listing", cart: true } as any;

// Today per state.
const TODAY: Record<string, string> = { rest: "2027-01-28", all: "2027-01-28", hover: "2027-01-28", day1: "2026-12-17", day5: "2026-12-21", later: "2028-01-28", failed: "2027-01-28", base: "2027-01-28" };
const today = TODAY[S] ?? TODAY.rest;
const dayAdd = (d: string, k: number) => new Date(Date.parse(d + "T12:00:00Z") + k * 864e5).toISOString().slice(0, 10);
const START = "2026-12-17";
const span = Math.round((Date.parse(today) - Date.parse(START)) / 864e5) + 1;
// A seeded walk: drift up, a few jumps where History has entries.
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const JUMPS: Record<string, number> = { "2027-01-09": 21000, "2027-01-20": -6400, "2027-01-28": 2640, "2026-12-19": 4800, "2026-12-17": 0, "2027-06-02": 38000, "2027-09-14": -12000 };
const series: any[] = [];
let v = 318000;
for (let i = 0; i < span; i++) {
  const day = dayAdd(START, i);
  if (i > 0) v += Math.round((rnd() - 0.44) * 2600) + (JUMPS[day] ?? 0) + (day >= "2027-11-10" && day <= "2027-11-20" ? 2400 : 0);
  series.push({ day, cents: v });
}
const marks = Object.entries(JUMPS).filter(([d, j]) => d <= today && d > START && j !== 0).map(([day, j]) => ({ day, kind: j > 0 ? "added" : "removed" }));
const movers = [
  { name: "The One Ring", set: "LTR", copies: 1, fromCents: 6450, toCents: 7980 },
  { name: "Jeweled Lotus", set: "CMR", copies: 1, fromCents: 7920, toCents: 6830 },
  { name: "Smothering Tithe", set: "RNA", copies: 2, fromCents: 2110, toCents: 2640 },
  { name: "Dockside Extortionist", set: "C19", copies: 1, fromCents: 4280, toCents: 3810 },
  { name: "Cyclonic Rift", set: "RTR", copies: 1, fromCents: 3060, toCents: 3420 },
];
const splitOf = (days: number | null) => {
  const from = days === null ? 0 : Math.max(0, series.length - 1 - days);
  const delta = series[series.length - 1].cents - series[from].cents;
  const cards = series.slice(from + 1).reduce((t, p) => t + (JUMPS[p.day] ?? 0), 0);
  return { prices: delta - cards, cards };
};
const ranges: any = S === "day5" ? { all: { split: splitOf(null), movers: movers.slice(0, 3).map((m) => ({ ...m, toCents: m.fromCents + Math.round((m.toCents - m.fromCents) / 3) })) } }
  : { "30": { split: splitOf(30), movers }, "90": { split: splitOf(90), movers }, "365": { split: splitOf(365), movers }, all: { split: splitOf(null), movers } };
const value: any = S === "failed" ? { ok: false, store: STORE } : { ok: true, store: STORE, age: "updated today", series, marks, ranges, priced: 1204, copies: 1251 };
const worth = series[series.length - 1].cents;

// History entries around the fixture's days.
const E = (id: string, at: string, over: any) => ({ id, seq: 1, createdAt: new Date(at), kind: "add", source: null, raised: 1, lowered: 0, rowCount: 1,
  copiesUp: 1, copiesDown: 0, removesOnly: false, correction: null, correctionMove: null, revertsId: null, revertedBy: null, revertsVisible: false, revertedByVisible: false,
  uploadFilename: null, firstName: "Sol Ring", shoppingDeck: null, shoppingCart: false, preconName: null, addedFromDeck: null, cartDecks: null, wentTo: null, ...over });
const ENTRIES: Record<string, any[]> = {
  late: [
    E("e4", `${today}T16:40:00Z`, { kind: "add", firstName: "Smothering Tithe", copiesUp: 1 }),
    E("e3", "2027-01-20T23:12:00Z", { kind: "edit", removesOnly: true, raised: 0, lowered: 2, rowCount: 2, copiesUp: 0, copiesDown: 2, firstName: "Mana Crypt" }),
    E("e2", "2027-01-09T18:05:00Z", { kind: "upload_add", source: "manabox", uploadFilename: "ManaBox_Collection.csv", raised: 38, rowCount: 38, copiesUp: 41, firstName: "Ancient Tomb" }),
  ],
  day5: [
    E("e2", "2026-12-19T19:30:00Z", { kind: "upload_add", source: "manabox", uploadFilename: "ManaBox_Collection.csv", raised: 12, rowCount: 12, copiesUp: 14, firstName: "Ancient Tomb" }),
    E("e1", "2026-12-17T15:00:00Z", { kind: "add", firstName: "Sol Ring" }),
  ],
  day1: [E("e1", "2026-12-17T15:00:00Z", { kind: "add", firstName: "Sol Ring" })],
};
const entries = S === "day1" ? ENTRIES.day1 : S === "day5" ? ENTRIES.day5 : ENTRIES.late;
const nowMs = Date.parse(`${today}T21:00:00Z`);

function Page() {
  React.useEffect(() => {
    (globalThis as any).__act = {
      refreshCollectionHeader: async () => ({ stats: { totalCards: 1342, uniqueCards: 1108, tokens: 22, worthCents: PROP ? worth : undefined }, lastUpdatedLabel: "today", historyHasEntries: true }),
      loadHistoryLiveFor: async () => ({}),
    };
  }, []);
  return (
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} theme={"amonkhet" as any} credits={null} face={null as any} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme={"amonkhet" as any} installed={false} credits={null} face={null as any} />
        <main className="flex min-w-0 flex-1 flex-col">
          <CollectionPlaceHead stats={{ totalCards: 1342, uniqueCards: 1108, tokens: 22, ...(PROP ? { worthCents: worth } : {}) } as any} lastUpdatedLabel="today" editEnabled historyHasEntries preconPick scan wishlistEnabled />
          <ZoneProvider zone="America/Denver">
            <div className="flex flex-col">
              {FIX.boxOnly ? <div className="p-[16px] md:p-[34px]"><VB.ValueBox data={value} initialRange={FIX.range} hover={FIX.hover} /></div> :
              <HistoryList initial={entries as any} nextBefore={null} nowMs={nowMs} reachesBack={new Date(nowMs - 90 * 864e5)} ship={new Date("2026-09-01T00:00:00Z")} timeZone="America/Denver"
                {...(PROP ? { value } : {})} />}
            </div>
          </ZoneProvider>
        </main>
      </div>
      <TabBar locked={false} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<TargetsProvider navLocked={false}><Page /></TargetsProvider>);
