// Keys, remaining surfaces (2026-11-29): every frame's HTML. Run once on the "today" tree (PFX=t) and once on the proposal.
import { writeFileSync, mkdirSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { shell, W } from "./shell";
import { SpineMobile } from "../src/components/decks/spine-mobile";
import { SpineDesktop } from "../src/components/decks/spine-desktop";
import { BuilderTabs } from "../src/components/decks/builder-tabs";
import { builderTabSpecs } from "../src/lib/decks/builder-tab-specs";
import { CardDetailContext } from "../src/components/cards/card-detail-context";
import { CardDetailProvider } from "../src/components/cards/card-detail-provider";
import { projected } from "../src/lib/demo/projected";
import { Decklist } from "../src/components/decks/decklist";
import { recommendedMix } from "../src/lib/decks/mix";
import { SwapToolsContext } from "../src/lib/swaps/context";
import { named } from "../src/lib/person-name/mint";
import { OpenPreconView } from "../src/components/decks/precons/open-precon-view";
import { FriendDeckView } from "../src/components/social/friend-deck-view";
import { TableLive } from "../src/components/rule-zero/table-live";
import { TABLES } from "../src/lib/social/rule-zero-fixtures";
import { DemoDialog } from "../src/components/landing/demo/demo";
import { DemoProviders } from "../src/components/landing/demo/demo-providers";
import { StepBody } from "../src/components/landing/demo/demo-steps";
import { landingCopy } from "../src/lib/copy/landing";
import { DEMO_PLAYER } from "../src/lib/demo/player";
import { FriendHead } from "../src/components/social/friend-head";
import { FriendStrip } from "../src/components/social/friend-strip";
import { FriendWishlist } from "../src/components/social/friend-wishlist";
import { DecksView } from "../src/components/decks/decks-view";
import { GamesPanel } from "../src/components/decks/games-panel";
import { summarizeGames } from "../src/lib/decks/games";
import { summarizeMatchups } from "../src/lib/decks/matchups";
import { SynergyPanel } from "../src/components/commanders/synergy-panel";
import { CoverageSection } from "../src/components/commanders/coverage-section";
import { commandersCopy } from "../src/lib/copy/commanders";
import { ROLE_TARGETS } from "../src/lib/recs/roles";

mkdirSync("dz/frames", { recursive: true });
const G = globalThis as any;
const PFX = process.env.PFX ?? "";
const ONLY = process.argv[2];
const frames: any[] = [];
const want = (id: string) => !ONLY || id.includes(ONLY);
const CTX: any = new Proxy({}, { get: (_t, k) => (k === "then" ? undefined : () => undefined) });
const ART = ["ashling", "ghalta", "gisa", "zimone", "sai", "giada", "jace", "killian", "lathliss", "miku", "rootha", "zada", "dina", "doom", "ool", "tchalla", "quintorius"];
const out = (id: string, dev: "phone" | "desk", html: string, vh?: number) => {
  html = html.replace(/https:\/\/cards\.example\/art\/([a-z0-9-]+)\.jpg/g, (_m, n: string) => `art/${ART.find((a) => n.includes(a)) ?? ART[n.length % ART.length]}.jpg`);
  // Card tiles set their src on the client: fill each from the art named in its tile's text.
  html += `<script>for(const i of document.querySelectorAll("img.art-lift:not([src])")){let n=i;for(let k=0;k<6&&n;k++){n=n.parentElement;const t=(n&&n.textContent||"").toLowerCase();const a=${JSON.stringify(ART)}.find(x=>t.includes(x));if(a){i.src="art/"+a+".jpg";break;}}}</script>`;
  writeFileSync(`dz/frames/${PFX}${id}.html`, html);
  frames.push({ id: PFX + id, dev, vh });
};
function page(id: string, dev: "phone" | "desk", path: string, body: () => ReactNode, vh?: number) {
  if (!want(id)) return;
  G.__VW = dev === "desk" ? 1300 : 390;
  out(id, dev, shell(<CardDetailProvider fetchCard={async () => null}>{body()}</CardDetailProvider>, path), vh);
}
const P: any = projected();
const D = P.decks.played;
const deck: any = { id: "d1", name: D.deckName, intent: null, commander: { ...D.commander, artCropUri: "art/a-ashling.jpg", imageUri: "art/c-ashling.jpg" }, partner: null };
function deckPage(id: string, dev: "phone" | "desk", view: string, body: () => ReactNode, vh?: number) {
  if (!want(id)) return;
  G.__VW = dev === "desk" ? 1300 : 390;
  const tabs = builderTabSpecs({ built: 99, suggestionCount: 40, gameCount: 6, versionCount: 3 } as any);
  const p: any = { deck, counts: { built: 99, ownedCount: 93, toBuyCount: 6 }, status: "Built" as const, onExport: () => {} };
  out(id, dev, shell(
    <CardDetailContext.Provider value={CTX}>
      <div className="flex flex-col min-h-dvh" style={{ background: "var(--bg)" }}>
        <SpineDesktop {...p} /><SpineMobile {...p} />
        <BuilderTabs tabs={tabs} view={view as any} onViewChange={() => {}} />
        {body()}
      </div>
    </CardDetailContext.Provider>, "/decks/d1"), vh);
}

// ---------- A1 · Open precon ----------
const pc = (name: string, over: any = {}) => ({
  oracleId: "o-" + name, name, typeLine: "Creature — Human", manaCost: "{2}{U}", layout: "normal", imageUri: over.img ? `art/${over.img}.jpg` : null, quantity: 1, foil: 0,
  isCommander: false, basic: false, owned: true, legal: true, printing: { scryfallId: `p-${name}`, setCode: "fdc", collectorNumber: "1", label: "FDC 1", imageUri: over.img ? `art/${over.img}.jpg` : null, backImageUri: null }, ...over,
});
const PRECON_CARDS = [
  pc("Zimone, Infinite Analyst", { isCommander: true, typeLine: "Legendary Creature — Human Wizard", manaCost: "{1}{G}{U}", img: "zimone", foil: 1 }),
  pc("Sai, Master Thopterist", { img: "sai" }), pc("Jace, the Mind Sculptor", { typeLine: "Legendary Planeswalker — Jace", owned: false, img: "jace" }),
  pc("Killian, Decisive Mentor", { img: "killian" }), pc("Miku, Song of the People", { owned: false, img: "miku" }), pc("Giada, Font of Hope", { img: "giada" }),
  pc("Sol Ring", { typeLine: "Artifact", manaCost: "{1}" }), pc("Arcane Signet", { typeLine: "Artifact", manaCost: "{2}", owned: false }), pc("Mind Stone", { typeLine: "Artifact", manaCost: "{2}" }),
  pc("Rhystic Study", { typeLine: "Enchantment", manaCost: "{2}{U}", owned: false }), pc("Growth Spiral", { typeLine: "Instant", manaCost: "{G}{U}" }), pc("Counterspell", { typeLine: "Instant", manaCost: "{U}{U}" }),
  pc("Command Tower", { typeLine: "Land", manaCost: null }), pc("Island", { typeLine: "Basic Land — Island", basic: true, quantity: 14, manaCost: null }),
];
const PRECON: any = {
  kind: "precon", setName: "Foundations Commander", hasCollection: true, cards: PRECON_CARDS, decks: [], addedOn: null, collector: null,
  row: { fileName: "InfiniteAnalysis_FDC", name: "Infinite Analysis", setCode: "FDC", releaseDate: "2026-11-14", twinName: null, commanders: [], identity: ["G", "U"], owned: 8, of: 13, unmapped: 0, built: [] },
};
const precon = (card: boolean) => () => { G.__STORE = { "the99:precons:openView": card ? "card" : "list" }; return <OpenPreconView precon={PRECON} fromNew={false} />; };

// ---------- A2 · Friend's deck ----------
const fc = (id: string, name: string, typeLine: string, owned: boolean, extra: any = {}) => ({
  oracleId: id, name, typeLine, cardTypeGroup: typeLine.includes("Land") ? "Lands" : typeLine.includes("Artifact") ? "Artifacts" : typeLine.includes("Instant") ? "Instants" : "Creatures",
  role: "other", cmc: 2, quantity: 1, manaCost: "{1}{U}", imageUri: `art/${id}.jpg`, printedName: null, printedSetCode: null, printedCollectorNumber: null, layout: "normal", owned, ...extra,
});
const FD: any = {
  id: "fd1", name: named("Thopter Factory"), commanders: [fc("sai", "Sai, Master Thopterist", "Legendary Creature — Human Artificer", true, { commander: true })],
  cards: [fc("killian", "Killian, Decisive Mentor", "Legendary Creature — Human Warlock", true), fc("jace", "Jace, the Mind Sculptor", "Legendary Planeswalker — Jace", false),
    fc("zimone", "Zimone, Infinite Analyst", "Legendary Creature — Human Wizard", true), fc("giada", "Giada, Font of Hope", "Legendary Creature — Angel", false),
    fc("sol", "Sol Ring", "Artifact", true), fc("signet", "Arcane Signet", "Artifact", false), fc("stone", "Mind Stone", "Artifact", true),
    fc("cs", "Counterspell", "Instant", true), fc("isl", "Island", "Basic Land — Island", false, { quantity: 27 })],
  colorIdentity: ["U"], artCropUri: "art/sai.jpg", built: 99, bodySize: 99, shares: [{ deckId: "v1", deckName: "Thopter Works", shared: 38, sameCommanders: true }],
};
const FRIEND = { publicId: "00000000-0000-4000-8000-000000000002", displayName: named("Colin"), commander: null };
const friendDeck = () => { G.__STORE = { "the99:precons:openView": "list" }; return <FriendDeckView deck={FD} friend={FRIEND} />; };

// ---------- A3 · Rule Zero ----------
const table = () => <div className="flex w-full flex-1 flex-col"><TableLive initial={TABLES.T2 as any} now={new Date("2026-11-28T20:00:00Z")} /></div>;

// ---------- A4 · Landing demo ----------
const c = landingCopy.demo;
const HEADING = "m-0 font-display font-bold leading-[1.25] text-[color:var(--fg)] focus:outline-none";
const LABEL = "whitespace-nowrap font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-[color:var(--fg-muted)]";
const BUTTON = "inline-flex h-[44px] cursor-pointer items-center justify-center whitespace-nowrap rounded-[10px] px-[18px] text-[14px]";
function demo(id: string, dev: "phone" | "desk", at: number) {
  if (!want(id)) return;
  G.__VW = dev === "desk" ? 1300 : 390;
  const steps: any[] = [...c.steps.slice(0, 6), { id: c.upgradeStep.id, title: c.upgradeStep.title, press: c.upgradeStep.press, tags: [] }, ...c.steps.slice(6)];
  const step = steps[at];
  const ref = { current: null };
  const html = renderToString(W(
    <DemoDialog onClose={() => {}} onBackStep={() => false} returnFocusRef={ref} headingRef={ref} label={<span className={LABEL}>{c.step(at + 1, steps.length)}</span>} lit={at + 1} steps={steps} onSkip={() => {}}>
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_auto] lg:grid-cols-[320px_minmax(0,1fr)] lg:grid-rows-[auto_auto_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="min-h-0 overflow-y-auto overscroll-contain lg:contents">
          <div className="mx-auto flex w-full max-w-[680px] flex-col gap-[10px] px-[16px] pb-[14px] pt-[16px] lg:col-start-1 lg:row-start-1 lg:mx-0 lg:max-w-none lg:px-[28px] lg:pb-[8px] lg:pt-[28px]">
            <h3 className={`${HEADING} text-[19px] lg:text-[23px]`}>{step.title(DEMO_PLAYER)}</h3>
            <p className="m-0 text-[14px] leading-[1.6] text-[color:var(--fg-body)]">{step.line ? step.line(DEMO_PLAYER, "") : ""}</p>
          </div>
          <div className="min-w-0 border-t border-solid border-t-[color:var(--border)] bg-[color:var(--bg)] lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:border-l lg:border-t-0 lg:border-l-[color:var(--border)]">
            <div className="mx-auto w-full max-w-[680px] lg:max-w-[1080px]">
              <div className="relative p-[16px] lg:px-[28px] lg:py-[24px]">
                <span className="absolute right-[12px] top-[8px] font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-[color:var(--fg-faint)]">{c.stage(DEMO_PLAYER)}</span>
                <div data-testid="demo-app" className="pt-[10px]">
                  <DemoProviders onOpen={() => {}} onClose={() => {}} openOracleId={null}>
                    <StepBody index={at} data={P} publicPages={false} onOpenCard={() => {}} />
                  </DemoProviders>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="row-start-2 border-t border-solid border-t-[color:var(--border-strong)] bg-[color:var(--surface-raised)] lg:col-start-1 lg:row-start-2 lg:border-t-0 lg:bg-transparent">
          <div className="mx-auto flex w-full max-w-[680px] items-center gap-[10px] px-[16px] py-[12px] md:justify-end lg:mx-0 lg:max-w-none lg:justify-start lg:px-[28px] lg:pb-[24px] lg:pt-[8px]">
            <button type="button" className={`${BUTTON} border border-solid border-[color:var(--border-strong)] bg-transparent px-[14px] font-normal text-[color:var(--fg)]`}>{c.back}</button>
            <button type="button" className={`${BUTTON} border-0 bg-[color:var(--fg)] font-medium text-[color:var(--bg)] flex-1 md:w-[180px] md:flex-none`}>{c.next}</button>
          </div>
        </div>
      </div>
    </DemoDialog>, "/"));
  out(id, dev, html);
}

// ---------- A5 · Friend's wishlist ----------
const COLIN = "7b0c1f40-3a55-4e1a-9d0e-2c6d5a8b9e01";
const colinF = { publicId: COLIN, displayName: named("Colin"), since: new Date(Date.UTC(2026, 8, 14)), commander: { oracleId: "o-ghalta", name: "Ghalta, Primal Hunger", artCropUri: "art/ghalta.jpg" } };
const CARDS: [string, string, number][] = [["lathliss", "Lathliss, Dragon Queen", 2], ["giada", "Giada, Font of Hope", 1], ["zimone", "Zimone, Infinite Analyst", 1], ["jace", "Jace, the Mind Sculptor", 1],
  ["killian", "Killian, Decisive Mentor", 1], ["miku", "Miku, Song of the People", 1], ["rootha", "Rootha, Mastering the Moment", 1], ["quintorius", "Quintorius Kand", 1]];
const wlLines = CARDS.map(([img, name, q]) => ({ oracleId: "o-" + img, name, quantity: q, imageUri: `art/${img}.jpg`, layout: "normal", backImageUri: null }));
const hv = (img: string, o: any = {}) => ({ oracleId: "o-" + img, spare: 1, mark: null, requestId: null, daysLeft: null, copies: null, ...o });
const HAVES = [hv("lathliss"), hv("giada", { mark: "asked", requestId: "r1", daysLeft: 5 }), hv("jace", { mark: "offered", daysLeft: 6 }), hv("killian", { mark: "accepted" }), hv("rootha", { under: 2 })];
const wish = () => (
  <div className="w-full px-[14px] pt-[18px] pb-[30px] md:px-[34px] md:pt-[28px] md:pb-[34px]">
    <FriendHead friend={colinF as any} nowMs={Date.UTC(2026, 10, 28, 15)} />
    <FriendStrip publicId={COLIN} counts={{ decks: 4, spares: 25, wishlist: wlLines.length }} />
    <FriendWishlist name={named("Colin")} friendPublicId={COLIN} lines={wlLines as any} haves={HAVES as any} />
  </div>
);

// ---------- A6 · Deck Shopping, I got it off ----------
const dcards = D.cards.map((x: any, i: number) => ({ ...x, owned: i % 17 === 5 ? false : x.owned, price: i % 17 === 5 || !x.owned ? { cents: [349, 1299, 89, 645, 250, 1899][i % 6], foilCents: null, etchedCents: null, asOf: new Date("2026-11-27") } : x.price }));
const mix = recommendedMix(null, false, "nonland" as any);
const tools: any = new Proxy({ deckId: "d1", deckName: "x", storedLimitCents: 500, limitCents: 500, receipts: [], standIns: null, standInsFromCard: false }, { get: (t: any, k) => (k in t ? t[k] : k === "then" ? undefined : () => undefined) });
const shopping = () => (
  <SwapToolsContext.Provider value={tools}>
    <Decklist mix={mix} deckId="d1" cards={dcards} unresolvedRows={[]} commanderOracleId={deck.commander.oracleId} commander={deck.commander} partner={null}
      deckOracleIds={dcards.map((x: any) => x.oracleId)} built={99} bodySize={99} filter="shopping" grouping="type" onFilterChange={() => {}} onGroupingChange={() => {}}
      newestAsOf={new Date("2026-11-27")} shoppingFigures={Object.fromEntries(dcards.filter((x: any) => !x.owned).map((x: any, i: number) => [x.oracleId, [349, 1299, 89, 645, 250, 1899][i % 6]]))} onLockModeChange={() => {}} />
  </SwapToolsContext.Provider>
);

// ---------- A7 · /decks lineup ----------
const NOW = "2026-11-28T12:00:00.000Z";
const DK = (id: string, name: string, cmd: string, ci: string[], art: string, over: any = {}): any => ({ id, name, commanderName: cmd, commanderColorIdentity: ci, commanderImageUri: null, commanderArtCropUri: `art/${art}.jpg`,
  partnerName: null, partnerColorIdentity: null, folderId: null, folderName: null, statusPill: "Draft", bracket: null, built: 99, ownedCount: 99, toBuyCount: 0, unresolvedCount: 0, pendingChanges: 0, versionNumber: null,
  createdAt: new Date("2026-08-01"), lastPlayedAt: null, lastEditedAt: new Date("2026-11-10"), lastCommittedAt: null, inUseElsewhere: 0, proxiedCount: 0, notice: null, hiddenFromFriends: false, ...over });
const DECKS = [DK("ashen", "Ashen Banner Parade", "Ashling, the Limitless", ["W", "U", "B", "R", "G"], "c-ashling"), DK("hollow", "Hollow Oak Hours", "Beorn, the Fierce", ["G"], "c-beorn"),
  DK("lantern", "Lanternlight Tinkers", "Cayth, Famed Mechanist", ["W", "U"], "c-cayth"), DK("salt", "Saltmarsh Reclamation", "Arlinn, the Pack's Hope", ["R", "G"], "c-arlinn")];
const game = (day: string, result: "win" | "loss" = "loss") => ({ result, playedAt: `${day}T20:00:00.000Z`, podSize: 4 });
const b = (manaValue: number, lands: number, ramp: number, draw: number, removal: number, valueCents: number) => ({ manaValue, lands, ramp, draw, removal, valueCents });
const LD = (id: string, name: string, identity: string[], o: any) => ({ id, name, identity, brew: false, bracket: null, games: [], build: null, basis: name, ...o });
const LINEUP: any = {
  decks: [LD("ashen", "Ashen Banner Parade", ["W", "U", "B", "R", "G"], { games: [game("2026-11-26", "win")], build: b(3.1, 36, 12, 9, 8, 41210) }),
    LD("hollow", "Hollow Oak Hours", ["G"], { games: [game("2026-11-12")], build: b(3.4, 37, 15, 7, 6, 24517) }),
    LD("lantern", "Lanternlight Tinkers", ["W", "U"], { build: b(2.9, 35, 10, 12, 9, 24945) }),
    LD("salt", "Saltmarsh Reclamation", ["R", "G"], { games: [game("2026-10-30", "win")], build: b(3.3, 36, 13, 8, 7, 23331) })],
  pricesAsOf: "2026-11-28T10:00:00.000Z",
  shared: [
    { oracleId: "sol", name: "Sol Ring", imageUri: null, owned: 2, decks: [{ id: "ashen", wants: 1, held: 1 }, { id: "hollow", wants: 1, held: 1 }, { id: "lantern", wants: 1, held: 0 }, { id: "salt", wants: 1, held: 0 }] },
    { oracleId: "signet", name: "Arcane Signet", imageUri: null, owned: 3, decks: [{ id: "ashen", wants: 1, held: 1 }, { id: "lantern", wants: 1, held: 1 }, { id: "salt", wants: 1, held: 1 }] },
    { oracleId: "chalice", name: "Everflowing Chalice", imageUri: null, owned: 1, decks: [{ id: "hollow", wants: 1, held: 1 }, { id: "lantern", wants: 1, held: 0 }] },
  ],
  cardCounts: { all: 312, finished: 290 }, collection: null,
};
const SHOP: any = { byDeck: new Map(), total: { copies: 45, cents: 76663, pricedCopies: 45 } };
const lineup = () => <DecksView decks={DECKS} folders={[]} shopping={SHOP} buildable={9} cards={1284} now={NOW} friendPrefs={{ seeDecks: true, seeUnfinished: false } as any}
  lineup={{ data: LINEUP, view: "stats" as any, foldServer: "among,shared" }} />;

// ---------- B · Games tab matchups ----------
const dg = (id: string, result: any, day: number) => ({ id, result, podSize: 4, playedAt: new Date(Date.UTC(2026, 10, day, 20)), versionNumber: null, note: null, worked: [], hurt: [] });
const cmd = (img: string, name: string) => ({ oracleId: "o-" + img, name, imageUri: `art/${img}.jpg`, artCropUri: `art/${img}.jpg` });
const seat = (o: any) => ({ seat: 1, friend: null, deckName: null, commander: null, partner: null, colorIdentity: [], label: null, won: false, ...o });
const GAMES = [dg("g1", "win", 26), dg("g2", "loss", 22), dg("g3", "loss", 19), dg("g4", "win", 15), dg("g5", "draw", 11), dg("g6", "loss", 6)];
const OPP: Record<string, any[]> = {
  g1: [seat({ commander: cmd("ghalta", "Ghalta, Primal Hunger"), colorIdentity: ["G"] }), seat({ seat: 2, commander: cmd("sai", "Sai, Master Thopterist"), colorIdentity: ["U"] })],
  g2: [seat({ commander: cmd("ghalta", "Ghalta, Primal Hunger"), colorIdentity: ["G"], won: true }), seat({ seat: 2, commander: cmd("gisa", "Gisa, the Hellraiser"), colorIdentity: ["B"] })],
  g3: [seat({ commander: cmd("sai", "Sai, Master Thopterist"), colorIdentity: ["U"] }), seat({ seat: 2, commander: cmd("gisa", "Gisa, the Hellraiser"), colorIdentity: ["B"], won: true })],
  g4: [seat({ commander: cmd("ghalta", "Ghalta, Primal Hunger"), colorIdentity: ["G"] })],
  g5: [seat({ commander: cmd("sai", "Sai, Master Thopterist"), colorIdentity: ["U"] })],
  g6: [seat({ commander: cmd("ghalta", "Ghalta, Primal Hunger"), colorIdentity: ["G"] }), seat({ seat: 2, commander: cmd("zada", "Zada, Hedron Grinder"), colorIdentity: ["R"] })],
};
const games = () => (
  <div className="px-[16px] pb-[30px] pt-[14px] md:px-[30px]">
    <GamesPanel deckId="d1" deck={{ name: D.deckName, artUri: null } as any} games={GAMES as any} summary={summarizeGames(GAMES as any)}
      gameOpponents={{ opponents: OPP, matchups: summarizeMatchups(GAMES as any, new Map(Object.entries(OPP)) as any) } as any} />
  </div>
);

// ---------- B · Commander page: Role coverage and Synergy ----------
const SYN = [["killian", "Killian, Decisive Mentor", 62, 41, true], ["zimone", "Zimone, Infinite Analyst", 55, 38, false], ["sai", "Sai, Master Thopterist", 48, 30, true],
  ["jace", "Jace, the Mind Sculptor", 44, 22, false], ["giada", "Giada, Font of Hope", 40, 19, true], ["miku", "Miku, Song of the People", 31, 14, true], ["rootha", "Rootha, Mastering the Moment", 28, 11, false],
  ["lathliss", "Lathliss, Dragon Queen", 22, 9, true]].map(([img, name, pct, pts, owned]: any) => ({
  oracleId: "o-" + img, name, typeLine: "Legendary Creature — Human", facet: "creature", inclusionPct: pct, imageUri: `art/${img}.jpg`, synergyPts: pts, owned,
  committedTo: null, availability: owned ? { owned: 1, hard: 0, soft: 0, free: 1, claims: [] } : null, price: owned ? null : { cents: 449, foilCents: null, etchedCents: null, asOf: new Date("2026-11-27") }, manaCost: "{2}{U}",
}));
const CMD_HEAD = (desk: boolean) => (
  <div className="flex flex-col gap-[4px]" style={{ padding: desk ? "26px 36px 0" : "18px 16px 0" }}>
    <p className="m-0 font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">Commanders</p>
    <h1 className="m-0 font-display text-[24px] font-bold text-[color:var(--fg)]">Zimone, Infinite Analyst</h1>
  </div>
);
const synergy = (desk: boolean) => () => (
  <div>
    {CMD_HEAD(desk)}
    <div style={{ padding: desk ? "20px 36px 40px 416px" : "16px 16px 30px" }}>
      <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 16, padding: desk ? "26px 28px" : "16px 14px" }}>
        <div className="mb-[12px]"><h2 className="font-display font-[600] m-0" style={{ fontSize: 20, color: "var(--fg)" }}>{commandersCopy.synergy.heading}</h2></div>
        <SynergyPanel cards={SYN as any} ownedCount={62} edhrecTotal={258} selected={new Set()} onToggle={() => {}} width={desk ? "desktop" : "phone"} newestAsOf={new Date("2026-11-27")} />
      </div>
    </div>
  </div>
);
const rc = (n: string, pct: number | null) => ({ oracleId: "o-" + n, name: n, inclusionPct: pct, committedTo: null, availability: { owned: 1, hard: 0, soft: 0, free: 1, claims: [] } });
const ROLE_CARDS: any = {
  ramp: [rc("Sol Ring", 88), rc("Arcane Signet", 81), rc("Kodama's Reach", 44), rc("Nature's Lore", 37), rc("Three Visits", null), rc("Rampant Growth", 29)],
  draw: [rc("Rhystic Study", 52), rc("Mystic Remora", 33), rc("Fact or Fiction", null), rc("Growth Spiral", 21)],
  removal: [rc("Swords to Plowshares", 61), rc("Beast Within", 34), rc("Pongify", 18)],
  wipes: [rc("Cyclonic Rift", 47), rc("Evacuation", null)],
};
const coverage = (desk: boolean) => () => (
  <div>
    {CMD_HEAD(desk)}
    <div style={{ padding: desk ? "20px 36px 40px 416px" : "16px 16px 30px" }}>
      <CoverageSection width={desk ? "desktop" : "phone"} slug="zimone" markerElsewhere={false} roleCards={ROLE_CARDS} roleCounts={{ ramp: 14, draw: 9, removal: 6, wipes: 2 } as any}
        roleTargets={{ of: "flat", targets: { ...ROLE_TARGETS } } as any} synergyState="ok" avail="all" roleBasis="classifier" retryCoverageFigures={async () => null} />
    </div>
  </div>
);

for (const dev of ["phone", "desk"] as const) {
  const d = dev === "desk" ? "d" : "p";
  const ph = dev === "phone";
  page(`${d}-precon`, dev, "/decks/precons/InfiniteAnalysis_FDC", precon(false), ph ? 1250 : 1000);
  page(`${d}-precon-card`, dev, "/decks/precons/InfiniteAnalysis_FDC", precon(true), ph ? 1250 : 1000);
  page(`${d}-fdeck`, dev, "/friends/x/decks/fd1", friendDeck, ph ? 1150 : 900);
  page(`${d}-rule0`, dev, "/friends/table/t2", table, ph ? 1500 : 1100);
  demo(`${d}-demo-deck`, dev, 3);
  demo(`${d}-demo-buy`, dev, 8);
  page(`${d}-fwish`, dev, `/friends/${COLIN}/wishlist`, wish, ph ? 1250 : 1000);
  deckPage(`${d}-shop`, dev, "decklist", shopping, ph ? 1300 : 1000);
  page(`${d}-lineup`, dev, "/decks", lineup, ph ? 1450 : 1450);
  deckPage(`${d}-games`, dev, "games", games, ph ? 1700 : 1200);
  page(`${d}-synergy`, dev, "/commanders/zimone", synergy(!ph), ph ? 1100 : 900);
  page(`${d}-coverage`, dev, "/commanders/zimone", coverage(!ph), ph ? 1500 : 1000);
}
writeFileSync(`dz/frames-a${PFX}.json`, JSON.stringify(frames));
console.log("ok", frames.length);
