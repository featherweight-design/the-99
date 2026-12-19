// Cohesion pass frames: Announcements + What's new (N), Upcoming precons (P), Precon upgrade (U).
/* eslint-disable */
const G = globalThis as any;
// Desk frames: a media-query store answers as a 1300 window would (the shipped SSR snapshot is the narrow branch).
const R = require("react");
const origSES = R.useSyncExternalStore;
R.useSyncExternalStore = (sub: any, get: any, server: any) =>
  origSES(sub, get, server && G.__DESK && /matchMedia/.test(String(get)) ? () => true : server);
// The feed sheet portals to document.body: draw it in place.
const RD = require("react-dom");
RD.createPortal = (el: any) => el;

import { app } from "./rig";
import { CardDetailProvider } from "../src/components/cards/card-detail-provider";
import { ArchiveView, ArchiveFoot } from "../src/components/announcements/archive-view";
import { JumpSheet } from "../src/components/announcements/jump-sheet";
import { toMonthCounts } from "../src/lib/announcements/archive-model";
import { WhatsNew } from "../src/components/home/whats-new";
import { FeedSheet } from "../src/components/feed/feed-sheet";
import { PreconListView } from "../src/components/decks/precons/precon-list-view";
import { UpgradeFlow } from "../src/components/decks/precons/upgrade/upgrade-flow";
import { UpgradeEntry } from "../src/components/decks/precons/upgrade/upgrade-entry";
import { DeckUpgradeHost } from "../src/components/decks/precons/upgrade/deck-upgrade";
import { runKey } from "../src/lib/precons/upgrade/targets";
import { encodePicks } from "../src/lib/precons/upgrade/flow";

// Globals set for one subtree only: Fizz renders siblings in order, so the closing sibling takes them away again.
const Set_ = ({ k, v }: any) => { G[k] = v; return null; };
const Unset = ({ k }: any) => { delete G[k]; return null; };
const ART = (n: string) => `https://cards.example/art/crop-${n}.jpg`;
function both(id: string, path: string, main: () => any, o: { dvh?: number; pvh?: number; bare?: boolean } = {}) {
  G.__DESK = true; app(`${id}-desk`, "desk", path, main, { vh: o.dvh, bare: o.bare });
  G.__DESK = false; app(`${id}-phone`, "phone", path, main, { vh: o.pvh, bare: o.bare });
}

// ---------- N: Announcements archive ----------
const NOW = "2026-12-19T12:00:00.000Z";
const post = (n: number, at: string, o: any = {}): any => ({
  key: `post:c${n}`, kind: "wizards-news", at, unseen: false, card: null, friend: null, href: null, opens: null, outbound: `/out/wizards/c${n}`,
  post: { title: `Post ${n}`, summary: `Summary ${n}`, hero: null, lists: null }, name: null, setSize: null, owned: null, drop: null, combo: null, answer: null, askable: false, ...o,
});
const items = [
  post(1, "2026-12-16T10:00:00Z", { post: { title: "Commander Legends returns with four new decks", summary: "A first look at the faces leading each deck, and when the lists go up.", hero: ART("ghalta"), lists: null } }),
  post(2, "2026-12-11T10:00:00Z", { kind: "secret-lair", post: { title: "Secret Lair: Winter Superdrop", summary: "Five drops, one week, all foil.", hero: ART("zimone"), lists: null } }),
  post(3, "2026-12-04T10:00:00Z", { kind: "commander-decklists", href: "/decks/precons#announced", post: { title: "Commander decklists: Edge of Eternities", summary: "Two of four lists are up.", hero: ART("jace"), lists: { n: 2, of: 4 } } }),
  post(4, "2026-11-27T10:00:00Z", { post: { title: "Banned and restricted announcement", summary: "No changes to Commander this time.", hero: null, lists: null } }),
  post(5, "2026-11-18T10:00:00Z", { kind: "secret-lair", post: { title: "Secret Lair x Final Fantasy", summary: "Four drops on sale this week.", hero: ART("miku"), lists: null } }),
  post(6, "2026-11-05T10:00:00Z", { post: { title: "Collecting Foundations", summary: "What is in each booster, and the odds.", hero: null, lists: null } }),
];
const counts = toMonthCounts([
  { ym: "2026-12", kind: "wizards-news", n: 1 }, { ym: "2026-12", kind: "secret-lair", n: 1 }, { ym: "2026-12", kind: "commander-decklists", n: 1 },
  { ym: "2026-11", kind: "wizards-news", n: 3 }, { ym: "2026-11", kind: "secret-lair", n: 2 },
  { ym: "2026-10", kind: "wizards-news", n: 4 }, { ym: "2025-02", kind: "commander-decklists", n: 2 }, { ym: "2015-09", kind: "wizards-news", n: 1 },
] as any);
const page = { items, next: "2026-11-05 10:00:00+00|x" };
both("N-archive", "/announcements", () => <ArchiveView kind="all" anchor={null} page={page as any} counts={counts} now={NOW} />, { dvh: 1500, pvh: 1900 });
// The foot's two states (the failed read is reached only after a press; the foot is exported): in a box as the archive draws it.
const Foot = () => (
  <div className="mx-auto flex w-full max-w-[860px] flex-col gap-[14px] p-[16px]">
    <div className="overflow-clip rounded-[14px] [border:1px_solid_var(--border)] bg-[color:var(--surface-inset)]">
      <ArchiveFoot shown={6} total={14} entry={{ items, next: "x", status: "failed" }} onMore={() => {}} />
    </div>
    <div className="overflow-clip rounded-[14px] [border:1px_solid_var(--border)] bg-[color:var(--surface-inset)]">
      <ArchiveFoot shown={6} total={14} entry={{ items, next: "x", status: "idle" }} onMore={() => {}} />
    </div>
  </div>
);
both("N-foot", "/announcements", Foot, { dvh: 260, pvh: 260, bare: true });
both("N-jump", "/announcements", () => (
  <div className="relative min-h-[600px]">
    <JumpSheet counts={counts} kind="all" current="2026-12" now={NOW} onPick={() => {}} onClose={() => {}} popover={!!G.__DESK} at={{ top: 40, left: 400, maxHeight: 520 } as any} />
  </div>
), { dvh: 640, pvh: 700, bare: true });

// ---------- N: What's new on Home ----------
const HNOW = "2026-10-22T12:00:00.000Z";
const v = (n: number, hoursAgo: number, o: any = {}): any => ({
  key: `k${n}`, kind: "new-set", at: new Date(Date.parse(HNOW) - hoursAgo * 3_600_000).toISOString(), unseen: false,
  card: null, friend: null, href: `/collection/sets/s${n}`, opens: null, outbound: null, name: `Set ${n}`, setSize: 280, owned: null, drop: null, combo: null, answer: null, askable: false, ...o,
});
const drop = v(9, 30, { kind: "secret-lair", name: null, href: null, outbound: "/out/wizards/c9", unseen: true,
  post: { title: "Secret Lair: Winter Superdrop", summary: "Four decks.", hero: ART("zimone"), lists: null, sale: { date: "2026-10-26", at: "2026-10-26T17:00:00.000Z", preQueueAt: null, zone: "America/Los_Angeles" } } });
const feedItems = [
  v(1, 2, { name: "Edge of Eternities", unseen: true }),
  v(2, 5, { kind: "wizards-news", name: null, href: null, outbound: "/out/wizards/c2", post: { title: "Commander Legends returns with four new decks", summary: "A first look at the faces leading each deck.", hero: ART("ghalta"), lists: null } }),
  v(3, 60, { name: "Final Fantasy" }),
  v(4, 90, { kind: "wizards-news", name: null, href: null, outbound: "/out/wizards/c4", post: { title: "Banned and restricted announcement", summary: "No changes to Commander this time.", hero: null, lists: null } }),
];
const feed: any = { chosen: true, on: ["new-set", "wizards-news", "secret-lair"], items: feedItems, unseen: 2, lead: null, upcoming: [drop] };
both("N-whatsnew", "/", () => (
  <div className="mx-auto w-full max-w-[720px] px-[16px] py-[24px]"><WhatsNew feed={feed} now={HNOW} zone="America/New_York" wide archive /></div>
), { dvh: 820, pvh: 1100, bare: true });
const renderSheet = () => (
  <FeedSheet items={[...feedItems, v(5, 200, { name: "Duskmourn" }), v(6, 300, { kind: "wizards-news", name: null, href: null, outbound: "/out/wizards/c6", post: { title: "Collecting Foundations", summary: "What is in each booster.", hero: null, lists: null } })]} now={HNOW} zone="America/New_York" unseen={2} onDismiss={() => {}} onClear={() => {}} onClose={() => {}} />
);
both("N-sheet", "/", () => <><Set_ k="document" v={{ body: null }} />{renderSheet()}<Unset k="document" /></>, { dvh: 860, pvh: 844, bare: true });

// ---------- P: Upcoming precons ----------
const prow = (name: string, releaseDate: string, art: string, over: any = {}): any => ({
  fileName: name.replace(/\W/g, ""), name, setCode: "SET", releaseDate, twinName: null,
  commanders: [{ oracleId: `${name}-c`, name: `${name} Commander`, imageUri: ART(art), colorIdentity: ["G"] }],
  identity: ["G"], owned: 31, of: 100, unmapped: 0, built: [], ...over,
});
const prows = [
  prow("Eldrazi Unbound", "2026-08-04", "ghalta"), prow("Calling All Angels", "2026-10-02", "giada", { identity: ["W"] }),
  prow("Prismari Artistry", "2026-04-21", "rootha", { identity: ["U", "R"] }), prow("Draconic Dissent", "2025-07-28", "lathliss", { identity: ["R"] }),
];
const rc = (id: string, name: string, art: string, ci: string[]): any => ({ oracleId: id, name, colorIdentity: ci, imageUriSmall: ART(art), imageUri: ART(art), backImageUri: null, collectorNumber: "1", scryfallId: `s${id}` });
const announced: any = {
  sets: [
    { code: "trc", name: "Star Trek Commander", releasesOn: "2027-01-13", cardCount: 41, parentName: null, arrivedAt: null, seen: false },
    { code: "mdc", name: "Darkhold Destiny Commander", releasesOn: "2027-04-09", cardCount: 40, parentName: null, arrivedAt: null, seen: false },
  ],
  commanders: { trc: [rc("a", "Christine Chapel, Combat Medic", "gisa", ["W"]), rc("b", "Spock, Logical Officer", "sai", ["U"]), rc("c", "Kirk, Daring Captain", "dina", ["R", "W"])], mdc: [rc("d", "Gargantos, the Endbringer", "doom", ["B", "G"])] },
  today: "2026-12-19", newCodes: ["trc"], opensByItself: true,
};
const init = { q: "", colours: [], order: null, view: null };
both("P-list", "/decks/precons", () => <PreconListView rows={prows} hasCollection fromNew={false} initial={init} query="" announced={announced} />, { dvh: 1300, pvh: 1800 });
both("P-none", "/decks/precons", () => <PreconListView rows={prows} hasCollection fromNew={false} initial={{ ...init, q: "zzyzx" }} query="q=zzyzx" announced={announced} />, { dvh: 760, pvh: 900 });

// ---------- U: Precon upgrade ----------
const strat = (key: string, label: string, blurb: string, backing: [string, string][]) => ({ key, label, blurb, source: "edhrec" as const, backingIds: backing.map((b) => b[0]), backing: backing.map(([oracleId, name]) => ({ oracleId, name })) });
const S1 = strat("spellslinger", "Spells", "Cast cheap instants and sorceries and turn each one into damage or cards.", [["c1", "Storm-Kiln Artist"], ["c2", "Archmage Emeritus"], ["c3", "Galazeth Prismari"], ["c4", "Sprite Dragon"]]);
const S2 = strat("tokens", "Tokens", "Copy the spells you cast and go wide with elementals.", [["c5", "Elemental Mastery"], ["c6", "Saheeli's Directive"], ["c7", "Ral, Storm Conduit"]]);
const lead = (key: string, name: string, art: string, strategies: any[], isFace: boolean): any => ({
  key, isFace, cards: [{ oracleId: key, name, manaCost: "{2}{U}{R}", cmc: 4, typeLine: "Legendary Creature" }], line: `${name} copies a spell each turn.`, strategies,
});
const upanel = (over: any = {}): any => ({
  boxBracket: 2, boxPermits: [1, 2], figures: {},
  commanders: [lead("rootha", "Rootha, Mastering the Moment", "rootha", [S1, S2], true), lead("muddle", "Muddle the Mischievous", "quintorius", [S2], false)],
  runs: [], listFp: "x",
  cards: { rootha: { cmc: 4, identity: ["U", "R"], owned: true }, muddle: { cmc: 4, identity: ["U", "R"], owned: false }, cut1: { cmc: 2, identity: ["U"], owned: true }, add1: { cmc: 1, identity: ["U"], owned: false }, cut2: { cmc: 3, identity: ["R"], owned: true }, add2: { cmc: 2, identity: ["R"], owned: true } },
  allowance: { used: 0, limit: 5, reopensAt: null, nextAt: null }, priceStore: null, ...over,
});
const art = new Map<string, string | null>([["rootha", ART("rootha")], ["muddle", ART("quintorius")], ["c1", ART("lathliss")], ["c2", ART("jace")], ["c3", ART("dina")], ["c5", ART("sai")], ["c6", ART("giada")], ["c7", ART("tchalla")]]);
const pair = (n: number) => ({ cutId: `cut${n}`, cut: `Cut ${n}`, addId: `add${n}`, add: `Add ${n}`, addCents: 120, reason: `Copies every cheap spell the deck already plays.`, cutReason: `Slow for this strategy.`, position: n });
const doneRun: any = {
  id: "r", status: "done", strategyKey: runKey("rootha", 3, "spellslinger"), strategyLabel: "Spells", refunded: false, createdAt: new Date("2026-12-10T12:00:00Z"), pricesAsOf: new Date("2026-12-10T12:00:00Z"),
  pairs: [pair(1), pair(2)], buyTotalCents: 120, bracketBefore: 2, bracketAfter: 3, bracketTarget: 3, listFp: "x",
  toBuy: { cards: 1, cents: 120, priced: 1 }, pricesDated: { behind: false, when: "Monday" }, owned: 1, themes: {}, deck: null, seenAt: new Date("2026-12-10T12:01:00Z"), unpicked: [],
};
const picks = { commander: "rootha", bracket: 3 as const, strategy: "spellslinger" };
const flow = (o: any = {}) => <UpgradeFlow fileName="prismari.json" precon="Prismari Artistry" panel={upanel(o.panel)} art={art} onClose={() => {}} onConfirm={() => {}} onRetry={() => {}} onStart={() => {}} {...o.props} />;
// The pick step: reached by props only through picks kept for the way back from Credits (session storage), which reopen at Strategy.
function withKept(fn: () => any) {
  const store = new Map([["the99:precon-upgrade:picks:prismari.json", encodePicks(picks)]]);
  const win = { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: () => {}, removeItem: () => {} } };
  return () => <><Set_ k="window" v={win} />{fn()}<Unset k="window" /></>;
}
both("U-pick", "/decks/precons/prismari", withKept(() => flow()), { dvh: 860, pvh: 844, bare: true });
const started = Date.now() - 12_000;
both("U-wait", "/decks/precons/prismari", () => flow({ props: { view: { kind: "wait", picks, startedAt: started } } }), { dvh: 700, pvh: 844, bare: true });
both("U-failed", "/decks/precons/prismari", () => flow({ props: { view: { kind: "failed", picks } } }), { dvh: 600, pvh: 844, bare: true });
both("U-result", "/decks/precons/prismari", () => <CardDetailProvider fetchCard={async () => null}>{flow({ panel: { runs: [doneRun] }, props: { view: { kind: "results", runId: "r" } } })}</CardDetailProvider>, { dvh: 1000, pvh: 844, bare: true });
// The entry, idle and with a run out (a pending run in the panel is the wait).
const pendingRun = { ...doneRun, id: "p", status: "pending", createdAt: new Date(Date.now() - 12_000), seenAt: null, pairs: [] };
both("U-entry", "/decks/precons/prismari", () => (
  <div className="mx-auto flex w-full max-w-[720px] flex-col gap-[18px] p-[16px]">
    <UpgradeEntry fileName="prismari.json" precon="Prismari Artistry" panel={upanel()} art={art} start={{} as any} />
    <UpgradeEntry fileName="prismari.json" precon="Prismari Artistry" panel={upanel({ runs: [pendingRun] })} art={art} start={{} as any} />
  </div>
), { dvh: 200, pvh: 220, bare: true });
const arrival = { name: "Prismari Artistry", setCode: "pca", cards: 100, unmapped: 0, owned: 41, of: 85 };
const dup = (p: any): any => ({ fileName: "prismari.json", precon: "Prismari Artistry", kind: "started", nextVersion: 1, panel: p, arrival, art: [...art.entries()] });
both("U-deck", "/decks/d1", () => (
  <div className="flex flex-col gap-[18px] py-[16px]">
    <DeckUpgradeHost deckId="d1" upgrade={dup(upanel())} receipt={null} commanderArt={[]} />
    <DeckUpgradeHost deckId="d1" upgrade={dup(upanel({ runs: [pendingRun] }))} receipt={null} commanderArt={[]} />
  </div>
), { dvh: 300, pvh: 320 });
