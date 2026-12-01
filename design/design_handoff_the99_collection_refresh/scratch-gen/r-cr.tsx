// Collection refresh R1: shipped components SSR'd with shipped CSS (BEFORE = main, AFTER = main + proposal.diff).
import { renderToString } from "react-dom/server";
import { writeFileSync, mkdirSync } from "node:fs";
import type { ReactNode } from "react";
import { NavRail, TabBar, MobileHeader } from "../src/components/shell/nav";
import { CardDetailProvider } from "../src/components/cards/card-detail-provider";
import { CollectionPlaceHead } from "../src/components/collection/collection-place-head";
import { HistoryList } from "../src/components/collection/history-list";
import { ArrivalsSummary } from "../src/components/collection/arrivals-summary";
import { ReplaceFlow } from "../src/components/collection/replace-flow";
import { UploadChoice } from "../src/components/collection/upload-choice";
import { ReviewScreen } from "../src/components/collection/review-screen";
import NotFound from "../src/app/not-found";
import RouteError from "../src/app/error";
import OfflinePage from "../src/app/offline/page";
import UnsubscribePage from "../src/app/unsubscribe/page";
import { TableBody } from "../src/components/rule-zero/table-body";
import { TableClosed } from "../src/components/rule-zero/table-closed";
import { TABLES, VIEWER_DECK_ID } from "../src/lib/social/rule-zero-fixtures";
import { ImportEntry } from "../src/components/decks/import-entry";
import { CreditsView } from "../src/components/credits/credits-view";
import { CreditsReadFailed } from "../src/components/credits/read-failed";
import { packOffers } from "../src/lib/copy/credits-page";
import { buildCreditsModel } from "../src/lib/payments/page-model";

const OUT = process.env.PFX ?? "a";
mkdirSync("dz/frames", { recursive: true });
const G = globalThis as any; G.__EAGER = true;
const frames: any[] = [];
const ONLY = process.argv[2];
export function app(id: string, dev: "phone" | "desk", path: string, main: () => ReactNode, opts: { vh?: number; bare?: boolean } = {}) {
  if (ONLY && !id.includes(ONLY)) return;
  if (opts.bare) {
    writeFileSync(`dz/frames/${OUT}-${id}.html`, renderToString(<>{main()}</>));
    frames.push({ id: `${OUT}-${id}`, dev, vh: opts.vh });
    return;
  }
  G.__PATH = path; G.__AV = { initials: "WC", art: null };
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  const door: any = { adminDoor: false, adminEnv: null, credits: null };
  writeFileSync(`dz/frames/${OUT}-${id}.html`, renderToString(
    <CardDetailProvider fetchCard={async () => null}>
      <div className="flex min-h-dvh flex-1">
        <NavRail locked={false} openLock={null as any} theme="amonkhet" {...door} friendsMoment={false} badges={badges} />
        <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
          <MobileHeader theme="amonkhet" {...door} />
          <main className="relative flex min-w-0 flex-1 flex-col">{main()}</main>
        </div>
        <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
      </div>
    </CardDetailProvider>,
  ));
  frames.push({ id: `${OUT}-${id}`, dev, vh: opts.vh });
}

// ---------- History ----------
const NOW = Date.parse("2026-11-30T19:20:00Z");
const ZONE = "America/Denver";
const D = (s: string) => new Date(s);
const cd = (...names: string[]) => ({ named: names.map((n, i) => ({ id: `d${i}${n.length}`, name: n })), more: 0, gone: 0 });
let seq = 100;
const he = (over: any): any => ({
  id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`, seq: seq++, kind: "add", source: null, raised: 1, lowered: 0, rowCount: 1,
  copiesUp: 1, copiesDown: 0, correction: null, correctionMove: null, removesOnly: false, revertsId: null, revertedBy: null,
  revertsVisible: true, revertedByVisible: true, uploadFilename: null, firstName: "Sol Ring", shoppingDeck: null, shoppingCart: false,
  preconName: null, addedFromDeck: null, cartDecks: null, wentTo: null, ...over,
});
const ENTRIES = [
  he({ createdAt: D("2026-11-30T19:08:00Z"), kind: "add", firstName: "Esper Sentinel", wentTo: { decks: cd("Ashen Banner Parade"), soft: false } }),
  he({ createdAt: D("2026-11-30T16:31:00Z"), kind: "upload_replace", uploadFilename: "moxfield_haves_2026-11-30.csv", rowCount: 214, raised: 160, lowered: 54, copiesUp: 188, copiesDown: 61,
    wentTo: { decks: { named: [{ id: "d1", name: "Ashen Banner Parade" }, { id: "d2", name: "Fire Lord's Court" }], more: 2, gone: 0 }, soft: false } }),
  he({ createdAt: D("2026-11-29T23:02:00Z"), kind: "edit", source: "shopping:dx", firstName: "Heartless Act", shoppingDeck: { id: "dx", name: "Fire Lord's Court" } }),
  he({ createdAt: D("2026-11-29T18:40:00Z"), kind: "edit", firstName: "Swords to Plowshares", correction: "finish", correctionMove: { quantity: 1, from: "nonfoil", to: "foil" }, rowCount: 2 }),
  he({ createdAt: D("2026-11-27T02:15:00Z"), kind: "edit", firstName: "Cyclonic Rift", removesOnly: true, rowCount: 1, raised: 0, lowered: 1, copiesUp: 0, copiesDown: 1, revertedBy: "rv" }),
  he({ createdAt: D("2026-11-12T21:00:00Z"), kind: "upload_sync", uploadFilename: "collection.csv", rowCount: 38, raised: 30, lowered: 8, copiesUp: 41, copiesDown: 9 }),
];
const head = () => <CollectionPlaceHead stats={{ totalCards: 2733, uniqueCards: 1904 }} lastUpdatedLabel="today" editEnabled historyHasEntries preconPick scan wishlistEnabled />;
const history = (entries: any[], next: number | null) => () => (
  <>
    {head()}
    <div className="flex flex-col">
      <HistoryList initial={entries} nextBefore={next} nowMs={NOW} reachesBack={D("2026-09-01T12:00:00Z")} ship={D("2026-09-01T12:00:00Z")} timeZone={ZONE} />
    </div>
  </>
);
app("H-desk", "desk", "/collection/history", history(ENTRIES, 99), { vh: 1240 });
app("H-phone", "phone", "/collection/history", history(ENTRIES, 99), { vh: 1640 });
app("HE-desk", "desk", "/collection/history", history([], null), { vh: 760 });
app("HE-phone", "phone", "/collection/history", history([], null), { vh: 844 });

// ---------- Receipt ----------
const CARDS: Record<string, string> = { o1: "Esper Sentinel", o2: "Smothering Tithe", o3: "Heartless Act", o4: "Swords to Plowshares", o5: "Cyclonic Rift", o6: "Rhystic Study", o7: "Teferi's Protection", o8: "Dockside Extortionist", o9: "Jeweled Lotus" };
const DECKS: Record<string, string> = { d1: "Ashen Banner Parade", d2: "Fire Lord's Court", d3: "Gargantos Tide" };
const SUM: any = {
  version: 3, totalBefore: 2546, totalAfter: 2733, arrived: 188, left: 61, issues: { unmatched: 0, parseErrors: 0 },
  cleared: [{ deckId: "d1", oracleId: "o1", copies: 1 }, { deckId: "d2", oracleId: "o2", copies: 1 }, { deckId: "d1", oracleId: "o3", copies: 1 }, { deckId: "d3", oracleId: "o4", copies: 1 }, { deckId: "d2", oracleId: "o5", copies: 1 }],
  still: [{ deckId: "d1", oracleId: "o6", owed: 1, reason: { kind: "partly", arrived: 1, wanted: 2 } }, { deckId: "d3", oracleId: "o7", owed: 1, reason: { kind: "gone" } }, { deckId: "d2", oracleId: "o8", owed: 1, reason: { kind: "unmatched" } }],
  contested: [{ oracleId: "o9", arrived: 1, ownedBefore: 0 }], nowShort: [],
  names: { cards: CARDS, decks: DECKS },
};
const CONT: any[] = [{ oracleId: "o9", cardName: "Jeweled Lotus", arrived: 1, fromImport: true, ownedBefore: 0, owned: 1, receiptAt: NOW - 3600e3, claimants: [
  { deckId: "d1", deckName: "Ashen Banner Parade", quantity: 1, commanderCopies: 0, granted: 0, since: NOW - 40 * 864e5, versionNumber: 3, allocated: 1 },
  { deckId: "d2", deckName: "Fire Lord's Court", quantity: 1, commanderCopies: 0, granted: 0, since: NOW - 12 * 864e5, versionNumber: 2, allocated: 0 }] }];
const receipt = (summary: any, contested: any[]) => () => (
  <section><ArrivalsSummary summary={summary} contested={contested} addedCopy chooser={{}} sync={null} mode="replace" preview={null} filename="moxfield_haves_2026-11-30.csv" stampDate="Nov 30, 2026" /></section>
);
const EMPTY = { ...SUM, cleared: [], still: [], contested: [] };
app("R-desk", "desk", "/collection/replace/summary/x", receipt(SUM, CONT), { vh: 1420 });
app("R-phone", "phone", "/collection/replace/summary/x", receipt(SUM, CONT), { vh: 2100 });
app("R0-desk", "desk", "/collection/replace/summary/x", receipt(EMPTY, []), { vh: 640 });
app("R0-phone", "phone", "/collection/replace/summary/x", receipt(EMPTY, []), { vh: 844 });
app("RX-desk", "desk", "/collection/replace/summary/x", receipt(null, []), { vh: 640 });
app("RX-phone", "phone", "/collection/replace/summary/x", receipt(null, []), { vh: 844 });

// ---------- Upload / choice / review ----------
app("U-desk", "desk", "/collection/replace", () => <section className="flex flex-1 flex-col"><ReplaceFlow currentCardCount={2733} deckCheck sync syncAnchored /></section>, { vh: 760 });
app("U-phone", "phone", "/collection/replace", () => <section className="flex flex-1 flex-col"><ReplaceFlow currentCardCount={2733} deckCheck sync syncAnchored /></section>, { vh: 844 });
const FACTS: any = { editsSinceUpload: 14, lastUploadAt: "2026-11-12T21:00:00Z", historyReaches: true };
const SYNC: any = { unavailable: null, anchorAt: "2026-11-12T21:00:00Z", figure: { before: 2733, after: 2860 }, note: null, next: { kind: "sync" }, stale: null, followUp: null };
const choice = () => <UploadChoice filename="moxfield_haves_2026-11-30.csv" rows={1904} replaceBefore={2733} replaceAfter={2790} addBefore={2733} addAfter={4402} facts={FACTS} overlap={{ held: 1610, of: 1904 }} sync={SYNC} picked="replace" onPick={() => {}} onContinue={() => {}} onCancel={() => {}} />;
app("C-desk", "desk", "/collection/replace", choice, { vh: 900 });
app("C-phone", "phone", "/collection/replace", choice, { vh: 844 });
app("CL-phone", "phone", "/collection/replace", choice, { vh: 1400 });
const lr = (i: number, name: string, before: number, after: number, edited = false): any => ({ oracleId: "x" + i, name, setCode: "cmm", collectorNumber: String(i), finish: "nonfoil", before, after, edited });
const PREV: any = { uploadId: "u1", matchedCardCount: 1890, skippedByDesignCount: 0, parseErrors: [{ line: 412, reason: "No card name in this line" }, { line: 1288, reason: "Quantity is not a number" }],
  unmatchedRows: [{ name: "Jace, the Mind Sculptr", setCode: "wwk", line: 88, quantity: 1 }, { name: "Lightning Bolt (Showcase)", setCode: "sld", line: 903, quantity: 2 }], currentCollectionCount: 2733, filename: "moxfield_haves_2026-11-30.csv", rowCount: 1904 };
const NAMES = ["Sol Ring", "Arcane Signet", "Command Tower", "Esper Sentinel", "Swords to Plowshares", "Heartless Act", "Cyclonic Rift", "Rhystic Study", "Smothering Tithe", "Counterspell"];
const list = (n: number, total: number, f: (i: number) => any) => ({ total, rows: Array.from({ length: n }, (_, i) => f(i)) });
const DETAIL: any = { unchanged: 1712, up: 120, down: 22, leaving: 31, copiesBefore: 2733, copiesAfter: 2790, newHoldings: 67, distinctCards: 173, overlap: { held: 1610, of: 1904 }, allOwned: false,
  lists: { leaving: list(10, 31, (i) => lr(i, NAMES[i], 1, 0, i === 1)), down: list(3, 22, (i) => lr(20 + i, NAMES[(i + 4) % 10], 3, 1)), up: list(4, 120, (i) => lr(40 + i, NAMES[(i + 6) % 10], i ? 1 : 0, 2)) } };
const CHANGE: any = { data: { raised: 120, lowered: 53, decks: [], editsSinceUpload: 14, lastUploadAt: "2026-11-12T21:00:00Z", historyReaches: true, detail: DETAIL },
  decks: [{ deckId: "d1", deckName: "Ashen Banner Parade", oracleId: "x1", cardName: "Arcane Signet", short: 1 }], fresh: new Set(), changed: false, failure: null };
const review = (change: any) => () => <ReviewScreen preview={PREV} onCancel={() => {}} onContinue={() => {}} change={change} mode="replace" step="STEP 3 OF 4" />;
app("V-desk", "desk", "/collection/replace", review(CHANGE), { vh: 1560 });
app("V-phone", "phone", "/collection/replace", review(CHANGE), { vh: 844 });
app("VL-phone", "phone", "/collection/replace", review(CHANGE), { vh: 2700 });
app("VE-phone", "phone", "/collection/replace", review({ ...CHANGE, failure: { body: "We couldn’t save that. Nothing in your collection changed." } }), { vh: 844 });

// ---------- P2: Error, 404, Offline, Unsubscribe ----------
const err: any = Object.assign(new Error("x"), { digest: "123" });
app("E-desk", "desk", "/decks/x", () => <RouteError error={err} retry={() => {}} />, { vh: 760 });
app("E-phone", "phone", "/decks/x", () => <RouteError error={err} retry={() => {}} />, { vh: 844 });
app("N-desk", "desk", "/nope", () => <NotFound />, { vh: 760 });
app("N-phone", "phone", "/nope", () => <NotFound />, { vh: 844 });
app("O-desk", "desk", "/offline", () => <OfflinePage />, { vh: 760, bare: true });
app("O-phone", "phone", "/offline", () => <OfflinePage />, { vh: 844, bare: true });

// ---------- P2: Credits ----------
const crRow = (id: string, source: any, units: number, d: string, cents: number | null) => ({ id, source, units, revokedUnits: 0, createdAt: new Date(d), externalId: cents ? "cs_" + id : null, amountCents: cents, currency: "usd" });
const crModel = () => { const r: any = buildCreditsModel({ switchOn: true, allowance: { used: 2, limit: 5, nextAt: null, pack: 52 } as any, history: [crRow("g1", "pack", 40, "2026-11-22T12:00:00Z", 500), crRow("g2", "pack", 40, "2026-10-02T12:00:00Z", 500)] as any, offers: packOffers(), now: new Date("2026-11-30T12:00:00Z") } as any); return r.model; };
app("K-desk", "desk", "/credits", () => <CreditsView model={crModel()} suggestedV2 ret={null} />, { vh: 1000 });
app("K-phone", "phone", "/credits", () => <CreditsView model={crModel()} suggestedV2 ret={null} />, { vh: 1420 });
app("KX-desk", "desk", "/credits", () => <CreditsReadFailed suggestedV2 />, { vh: 760 });
app("KX-phone", "phone", "/credits", () => <CreditsReadFailed suggestedV2 />, { vh: 844 });

// ---------- P2: Rule 0 table ----------
const T_NOW = new Date("2026-10-16T21:40:00Z");
const tLive = () => <div className="flex w-full flex-1 flex-col"><TableBody view={(TABLES as any).T2} now={T_NOW} /></div>;
const CLOSED: any = { tableId: "t", viewerDeckId: VIEWER_DECK_ID, podName: "Thursday night", setBy: "Colin", how: { kind: "host", byYou: false, by: "Colin", at: new Date("2026-10-16T23:52:00Z"), logOpen: true },
  faces: ["Colin", "Peter", "Hugh", "Ana"].map((name) => ({ name, artCropUri: null })), loggedAt: null, games: [], viewerDeckName: "Ghalta", pastKept: false, endedAt: new Date("2026-10-17T11:00:00Z") };
const tClosed = () => <div className="flex w-full flex-1 flex-col"><TableClosed closed={CLOSED} /></div>;
app("T-desk", "desk", "/friends/table/x", tLive, { vh: 900 });
app("T-phone", "phone", "/friends/table/x", tLive, { vh: 1880 });
app("TC-desk", "desk", "/friends/table/x", tClosed, { vh: 760 });
app("TC-phone", "phone", "/friends/table/x", tClosed, { vh: 844 });

// ---------- P2: deck import ----------
const imp = () => <div className="flex w-full flex-1 flex-col"><ImportEntry /></div>;
app("D-desk", "desk", "/decks/import", imp, { vh: 900 });
app("D-phone", "phone", "/decks/import", imp, { vh: 1100 });

(async () => {
  const U = await UnsubscribePage({ searchParams: Promise.resolve({}) } as any);
  app("X-desk", "desk", "/unsubscribe", () => U, { vh: 760, bare: true });
  app("X-phone", "phone", "/unsubscribe", () => U, { vh: 844, bare: true });

  const prev = (() => { try { return JSON.parse(require("node:fs").readFileSync("dz/frames.json", "utf8")); } catch { return []; } })();
  const ids = new Set(frames.map((f) => f.id));
  writeFileSync("dz/frames.json", JSON.stringify([...prev.filter((f: any) => !ids.has(f.id)), ...frames], null, 1));
  console.log(frames.length, "frames");
  
})();
