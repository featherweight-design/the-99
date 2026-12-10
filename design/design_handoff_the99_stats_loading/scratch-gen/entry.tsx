if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
import * as React from "react";
import { createRoot } from "react-dom/client";
import { NavRail, MobileHeader, TabBar } from "@/components/shell/nav";
import { DecksView } from "@/components/decks/decks-view";
import { ZoneProvider } from "@/components/zone-context";
import { LoadingScreen } from "@/components/shell/loading-screen";
import { shellCopy } from "@/lib/copy/shell";
import type { LineupData, LineupDeck } from "@/lib/lineup/types";
// The proposal's component; absent on base (build.mjs maps it to a stub there).
import * as SL from "@/components/decks/lineup/stats-loading";

const StatsLoading: any = (SL as any).StatsLoading ?? (() => null);
const FIX: any = (window as any).FIX;
const S: string = FIX.state ?? "loaded";
if (FIX.open !== undefined) { localStorage.setItem("the99:decks:stats:open", FIX.open); document.cookie = "decks_stats_open=" + encodeURIComponent(FIX.open) + "; Path=/"; }
const NOW = "2026-12-10T15:00:00.000Z";
const g = (day: string, result: "win" | "loss" = "loss", podSize = 4) => ({ result, playedAt: `${day}T20:00:00.000Z`, podSize });
const b = (mv: number, lands: number, ramp: number, draw: number, removal: number, cents: number) => ({ manaValue: mv, lands, ramp, draw, removal, valueCents: cents });
const D = (id: string, name: string, identity: string[], over: Partial<LineupDeck>): LineupDeck => ({ id, name, identity, brew: false, bracket: null, games: [], build: null, basis: name.split(",")[0], ...over });
const DECKS: LineupDeck[] = [
  D("ghalta", "Ghalta Stompy", ["G"], { bracket: { permits: [3], answered: 3 }, games: [g("2026-12-06", "win"), g("2026-11-29"), g("2026-11-15", "win"), g("2026-10-30")], build: b(3.4, 36, 14, 8, 7, 41250) }),
  D("zimone", "Jump Scare!", ["G", "U"], { bracket: { permits: [2], answered: 2 }, games: [g("2026-12-01"), g("2026-11-20", "win", 3)], build: b(3.1, 37, 11, 12, 8, 18900) }),
  D("lathliss", "Dragon Queen", ["R"], { bracket: { permits: [3], answered: null }, games: [g("2026-11-08", "win")], build: b(4.2, 35, 12, 6, 9, 52300) }),
  D("killian", "Ink Duelist", ["W", "B"], { bracket: { permits: [2, 3], answered: 2 }, games: [g("2026-10-14")], build: b(2.8, 36, 9, 10, 11, 23400) }),
  D("sai", "Thopter Factory", ["U"], { bracket: { permits: [2], answered: null }, build: b(2.9, 35, 10, 13, 6, 15600) }),
  D("rootha", "Rootha Spells", ["U", "R"], { brew: true, build: b(3.0, 36, 8, 11, 9, 9800) }),
];
const sh = (n: string, owned: number, ds: [string, number, number][]) => ({ oracleId: "o-" + n, name: n, owned, imageUri: null, decks: ds.map(([id, wants, held]) => ({ id, wants, held })) });
const DATA: LineupData = {
  decks: DECKS,
  pricesAsOf: "2026-12-10T06:00:00.000Z",
  shared: [
    sh("Sol Ring", 4, [["ghalta", 1, 1], ["zimone", 1, 1], ["lathliss", 1, 1], ["killian", 1, 1], ["sai", 1, 0]]),
    sh("Arcane Signet", 3, [["ghalta", 1, 1], ["lathliss", 1, 1], ["killian", 1, 1], ["sai", 1, 0]]),
    sh("Command Tower", 5, [["zimone", 1, 1], ["killian", 1, 1], ["rootha", 1, 1]]),
    sh("Swiftfoot Boots", 1, [["ghalta", 1, 1], ["lathliss", 1, 0]]),
    sh("Cultivate", 2, [["ghalta", 1, 1], ["zimone", 1, 1]]),
  ],
  cardCounts: { all: 412, finished: 361 },
  collection: {
    copies: 1840, cards: 1302, valueCents: 412000, pricedCopies: 1790, asOf: "2026-12-10T06:00:00.000Z",
    all: { inDeckCopies: 540, inDeckCents: 161000 }, finished: { inDeckCopies: 462, inDeckCents: 151000 },
    wanted: [
      { oracleId: "o-w1", name: "Beast Within", imageUri: null, owned: 2, wants: [{ deckId: "ghalta", n: 1 }], hits: [{ deckId: "ghalta", pct: 54 }, { deckId: "zimone", pct: 41 }] },
      { oracleId: "o-w2", name: "Rhystic Study", imageUri: null, owned: 1, wants: [], hits: [{ deckId: "sai", pct: 47 }] },
      { oracleId: "o-w3", name: "Chaos Warp", imageUri: null, owned: 1, wants: [], hits: [{ deckId: "lathliss", pct: 44 }, { deckId: "rootha", pct: 38 }] },
    ],
  },
};
const ART: Record<string, string> = { ghalta: "Ghalta, Primal Hunger", zimone: "Zimone, Mystery Unraveler", lathliss: "Lathliss, Dragon Queen", killian: "Killian, Ink Duelist", sai: "Sai, Master Thopterist", rootha: "Rootha, Mercurial Artist" };
const tile = (d: LineupDeck, i: number) => ({
  id: d.id, name: d.name, createdAt: new Date("2026-09-01"), commanderName: ART[d.id], commanderColorIdentity: d.identity, commanderImageUri: `http://app.local/art/${d.id}.jpg`, commanderArtCropUri: `http://app.local/art/${d.id}.jpg`,
  partnerName: null, partnerColorIdentity: null, folderId: null, folderName: null, built: 99, ownedCount: 90, toBuyCount: i % 2 ? 0 : 3, unresolvedCount: 0, pendingChanges: 0, versionNumber: d.brew ? null : 1,
  lastPlayedAt: d.games[0] ? new Date(d.games[0].playedAt) : null, lastEditedAt: new Date("2026-12-01"), lastCommittedAt: d.brew ? null : new Date("2026-11-01"), inUseElsewhere: 0, proxiedCount: 0, statusPill: d.brew ? "Draft" : "Complete", bracket: d.bracket ? { permits: [d.bracket.permits[0]], answered: null } : null,
});
const shopping = { byDeck: new Map([["ghalta", { copies: 3, cents: 2400, pricedCopies: 3 }], ["lathliss", { copies: 3, cents: 1900, pricedCopies: 3 }]]), total: { copies: 6, cents: 4300, pricedCopies: 6 } };

function Page() {
  const loaded = S === "loaded" || S === "press" || S === "fade";
  React.useEffect(() => { (globalThis as any).__act = { readLineupStats: () => new Promise(() => {}) }; }, []);
  const props: any = {
    decks: DECKS.map(tile), folders: [], shopping, precons: { summary: { count: 212, newest: "2026-11-14" } }, buildable: 40, cards: 1840, now: NOW,
    lineup: S === "press" ? { data: null, view: "tiles", foldServer: null } : { data: DATA, view: "stats", foldServer: FIX.open ?? null }, games: { data: null, failed: false },
  };
  return (
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} theme={"amonkhet" as any} credits={null} face={null as any} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme={"amonkhet" as any} installed={false} credits={null} face={null as any} />
        <main className="relative flex min-w-0 flex-1 flex-col">
          {loaded ? (
            <><ZoneProvider zone="America/Denver"><DecksView {...props} /></ZoneProvider>{S === "fade" ? <div className="absolute inset-0 flex flex-col bg-[color:var(--bg)]" style={{ opacity: 0.5 }}><StatsLoading watch={false} /></div> : null}</>
          ) : S === "today" ? (
            <LoadingScreen copy={shellCopy.loading.decks} watch={false} />
          ) : (
            <StatsLoading />
          )}
        </main>
      </div>
      <TabBar locked={false} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
