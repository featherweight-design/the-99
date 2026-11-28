// Keys round (2026-11-28): Consider panel, top-off list, /decks, precon upgrade result, all-decks cart. Proposal in src.
import { writeFileSync, mkdirSync } from "node:fs";
import type { ReactNode } from "react";
import { shell } from "./shell";
import { SpineMobile } from "../src/components/decks/spine-mobile";
import { SpineDesktop } from "../src/components/decks/spine-desktop";
import { BuilderTabs } from "../src/components/decks/builder-tabs";
import { builderTabSpecs } from "../src/lib/decks/builder-tab-specs";
import { CardDetailContext } from "../src/components/cards/card-detail-context";
import { CardDetailProvider } from "../src/components/cards/card-detail-provider";
import { projected } from "../src/lib/demo/projected";
import { ConsiderPanel } from "../src/components/decks/consider-panel";
import { recommendedMix } from "../src/lib/decks/mix";
import { DemoTopOffList } from "../src/components/landing/demo/demo-top-off";
import { DecksView } from "../src/components/decks/decks-view";
import { ResultView } from "../src/components/decks/precons/upgrade/result-view";
import { DemoProviders } from "../src/components/landing/demo/demo-providers";
import { preconUpgradeCopy } from "../src/lib/copy/precon-upgrade";
import { CartView } from "../src/components/decks/cart/cart-view";
import { named } from "../src/lib/person-name/mint";

mkdirSync("dz/frames", { recursive: true });
const G = globalThis as any;
const CTX: any = new Proxy({}, { get: (_t, k) => (k === "then" ? undefined : () => undefined) });
const P: any = projected();
const D = P.decks.played;
const deck: any = { id: "d1", name: D.deckName, intent: null, commander: { ...D.commander, artCropUri: "art/a-ashling.jpg", imageUri: "art/c-ashling.jpg" }, partner: null };
const frames: any[] = [];
const ONLY = process.argv[2];
const want = (id: string) => !ONLY || id.includes(ONLY);
function deckPage(id: string, dev: "phone" | "desk", view: string, body: () => ReactNode, vh?: number) {
  if (!want(id)) return;
  G.__VW = dev === "desk" ? 1300 : 390;
  const tabs = builderTabSpecs({ built: 99, suggestionCount: 40, gameCount: 6, versionCount: 3 } as any);
  const p: any = { deck, counts: { built: 99, ownedCount: 93, toBuyCount: 6 }, status: "Built" as const, onExport: () => {} };
  writeFileSync(`dz/frames/${id}.html`, shell(
    <CardDetailContext.Provider value={CTX}>
      <div className="flex flex-col min-h-dvh" style={{ background: "var(--bg)" }}>
        <SpineDesktop {...p} /><SpineMobile {...p} />
        <BuilderTabs tabs={tabs} view={view as any} onViewChange={() => {}} />
        {body()}
      </div>
    </CardDetailContext.Provider>, "/decks/d1"));
  frames.push({ id, dev, vh });
}
function page(id: string, dev: "phone" | "desk", path: string, body: () => ReactNode, vh?: number, overlay: ReactNode = null) {
  if (!want(id)) return;
  G.__VW = dev === "desk" ? 1300 : 390;
  writeFileSync(`dz/frames/${id}.html`, shell(<CardDetailProvider fetchCard={async () => null}>{body()}</CardDetailProvider>, path, overlay));
  frames.push({ id, dev, vh });
}

// ---------- Consider (Tuning › Consider) ----------
const sug = (slug: string, name: string, reason: any, role: any, owned: boolean, type: string, cost: string, mv: number, facts: any = null): any => ({
  oracleId: "o-" + slug, name, printedName: null, reason, reasonType: reason === "edhrec" ? "synergy" : "role", reasonLabel: reason, owned, inDeck: false,
  typeLine: type, comboPartner: null, cardTypeGroup: type.includes("Creature") ? "Creatures" : type.includes("Planeswalker") ? "Planeswalkers" : "Instants", role,
  imageUri: `art/${slug}.jpg`, manaCost: cost, manaValue: mv, inclusionPct: 30 + mv * 3, lift: null, synergyFigure: null,
  availability: owned ? { owned: 1, hard: 0, soft: 0, free: 1, claims: [] } : null, price: owned ? null : { cents: 349, foilCents: null, etchedCents: null, asOf: new Date("2026-11-22") }, facts,
});
const SUGS = [
  sug("killian", "Killian, Decisive Mentor", "draw", "draw", true, "Legendary Creature — Human Warlock", "{W}{B}", 2),
  sug("jace", "Jace, the Mind Sculptor", "draw", "draw", true, "Legendary Planeswalker — Jace", "{2}{U}{U}", 4, ["gameChanger"]),
  sug("zimone", "Zimone, Infinite Analyst", "draw", "draw", true, "Legendary Creature — Human Wizard", "{1}{G}{U}", 3),
  sug("sai", "Sai, Master Thopterist", "draw", "draw", false, "Legendary Creature — Human Artificer", "{2}{U}", 3),
  sug("miku", "Miku, Song of the People", "ramp", "ramp", true, "Legendary Creature — Dryad", "{2}{G}{W}", 4),
  sug("rootha", "Rootha, Mastering the Moment", "ramp", "ramp", true, "Legendary Creature — Elemental", "{2}{U}{R}", 4),
];
const consider = () => {
  const mix = recommendedMix(null, false, "nonland" as any);
  return (
    <div className="px-[16px] pb-[30px] pt-[14px] md:px-[30px]">
      <ConsiderPanel mix={mix} deckId="d1" declaredBracket={null} noteCounts={{} as any} suggestions={SUGS} deckCards={D.cards} deckOracleIds={D.cards.map((c: any) => c.oracleId)}
        commanderOracleId={deck.commander.oracleId} commanderShortName="Ashling" degraded={false} sort={"fit" as any} onSortChange={() => {}} newestAsOf={new Date("2026-11-22")} />
    </div>
  );
};
// ---------- Top off ----------
const topOff = () => <div className="px-[16px] pb-[30px] pt-[14px] md:px-[26px]"><DemoTopOffList topOff={P.topOff} /></div>;

// ---------- /decks ----------
const NOW = "2026-11-28T12:00:00.000Z";
const DK = (id: string, name: string, cmd: string, ci: string[], art: string, over: any = {}): any => ({ id, name, commanderName: cmd, commanderColorIdentity: ci, commanderImageUri: null, commanderArtCropUri: `art/${art}.jpg`,
  partnerName: null, partnerColorIdentity: null, folderId: null, folderName: null, statusPill: "Draft", bracket: null, built: 99, ownedCount: 99, toBuyCount: 0, unresolvedCount: 0, pendingChanges: 0, versionNumber: null,
  createdAt: new Date("2026-08-01"), lastPlayedAt: null, lastEditedAt: new Date("2026-11-10"), lastCommittedAt: null, inUseElsewhere: 0, proxiedCount: 0, notice: null, hiddenFromFriends: false, ...over });
const DECKS3 = [
  DK("d1", "Ashen Banner Parade", "Ashling, the Limitless", ["W", "U", "B", "R", "G"], "c-ashling", { statusPill: "To buy", toBuyCount: 8, ownedCount: 91, notice: { kind: "notLegalUnread", count: 1, dataUnread: 0 } }),
  DK("d2", "Hollow Oak Hours", "Beorn, the Fierce", ["G"], "c-beorn", { notice: { kind: "unread", count: 2 } }),
  DK("d3", "Lanternlight Tinkers", "Cayth, Famed Mechanist", ["W", "U"], "c-cayth", { built: 96, hiddenFromFriends: true }),
  DK("d4", "Saltmarsh Reclamation", "Arlinn, the Pack's Hope", ["R", "G"], "c-arlinn", { statusPill: "Building", built: 72 }),
  DK("d5", "Tidewrack Library", "Fire Lord Zuko", ["R"], "c-fire-lord-zuko", { statusPill: "Complete" }),
  DK("d6", "Thopter Works", "Atreus", ["B", "G"], "c-atreus"),
];
const DECKS1 = DECKS3.map((d: any, i: number) => ({ ...d, notice: i === 1 ? { kind: "unread", count: 2 } : null, hiddenFromFriends: false }));
const SHOP: any = { byDeck: new Map(), total: { copies: 45, cents: 76663, pricedCopies: 45 } };
const FP: any = { seeDecks: true, seeUnfinished: false };
const decks = (list: any[]) => () => <DecksView decks={list} folders={[]} shopping={SHOP} buildable={9} cards={1284} now={NOW} friendPrefs={FP} />;

// ---------- Precon upgrade result ----------
const u = P.upgrade;
function upgradeSheet(facts: Record<string, string[]>) {
  const panel = { ...u.panel, cards: { ...u.panel.cards } };
  for (const c of u.panel.commanders) for (const card of c.cards) panel.cards[card.oracleId] = { ...panel.cards[card.oracleId], facts: facts[card.name] ?? undefined };
  const run = { ...u.panel.runs[0], unpicked: [], deck: null };
  const copy = preconUpgradeCopy.flow;
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center" style={{ background: "color-mix(in oklab, black 62%, transparent)" }}>
      <div role="dialog" className="relative z-10 mx-auto flex h-[calc(100dvh-24px)] w-full flex-col gap-[14px] overflow-hidden rounded-[16px_16px_0_0] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] p-[10px_18px_18px] md:h-auto md:max-h-[88dvh] md:max-w-[720px] md:rounded-[14px] md:p-[24px_24px_20px]">
        <div className="mx-auto h-[4px] w-[36px] flex-none rounded-full bg-[color:var(--border-strong)] md:hidden" />
        <div className="flex flex-none items-start justify-between gap-[12px]">
          <h2 className="m-0 font-display text-[20px] font-normal text-[color:var(--fg)]">{copy.resultTitle}</h2>
          <span className="-mr-[10px] -mt-[10px] flex h-[44px] w-[44px] items-center justify-center text-[15px] text-[color:var(--fg-muted)]">✕</span>
        </div>
        <div data-body="" className="-m-[6px] flex min-h-0 flex-1 flex-col gap-[16px] overflow-y-auto overflow-x-hidden p-[6px]">
          <DemoProviders onOpen={() => {}} onClose={() => {}} openOracleId={null}><ResultView panel={panel as any} run={run as any} fileName="x" /></DemoProviders>
        </div>
      </div>
    </div>
  );
}
const preconBg = () => <div className="p-[16px] md:p-[28px]"><h1 className="m-0 font-display text-[24px] text-[color:var(--fg)]">{u.precon}</h1></div>;

// ---------- All-decks cart ----------
const NOWD = new Date("2026-11-26T08:00:00Z");
const line = (id: string, name: string, rows: [string, number][], owned = 0): any => ({ oracleId: `00000000-0000-4000-8000-0000000000${id}`, name, commander: false, owned, heldElsewhere: 0, heldBy: [],
  rows: rows.map(([deckId, cents]) => ({ deckId, quantity: 1, cents, state: "priced", commander: false, held: 0, finish: null })) });
const CART: any = { totalDecks: 5, priced: true, newestAsOf: NOWD, holders: [],
  decks: [{ id: "salt", name: "Saltmarsh Reclamation", brew: false, copies: 15, cents: 23331, pricedCopies: 15 }, { id: "hollow", name: "Hollow Oak Hours", brew: false, copies: 14, cents: 24517, pricedCopies: 14 },
    { id: "lantern", name: "Lanternlight Tinkers", brew: true, copies: 14, cents: 24945, pricedCopies: 14 }, { id: "ashen", name: "Ashen Banner Parade", brew: false, copies: 2, cents: 3870, pricedCopies: 2 }],
  lines: [line("01", "Basilisk Collar", [["salt", 824], ["hollow", 824]]), line("02", "Everflowing Chalice", [["hollow", 30], ["lantern", 30]]), line("03", "Hedron Archive", [["salt", 30]]),
    line("04", "Helm of the Host", [["hollow", 1074]]), line("05", "Herald's Horn", [["salt", 444]]), line("06", "Mind Stone", [["salt", 40], ["lantern", 40]]), line("07", "Jeska's Will", [["ashen", 3855]]),
    line("08", "Soulbright Flamekin", [["ashen", 15]])] };
const cart = (spares: boolean) => () => {
  const ids = CART.lines.map((l: any) => l.oracleId);
  G.__SPARES = spares ? [{ oracleId: ids[0], friend: { publicId: "p-c", displayName: named("Colin"), commander: null }, spare: 1 }, { oracleId: ids[3], friend: { publicId: "p-p", displayName: named("Peter"), commander: null }, spare: 1 }] : null;
  G.__ASKS = spares ? [{ id: "a1", oracleId: ids[3], holder: { publicId: "p-p", displayName: named("Peter") }, state: "open", daysLeft: 5, createdAt: "2026-11-27T00:00:00Z", answeredAt: null }] : null;
  return <CartView cart={CART} provenance={{ behind: false, when: "today" }} hasFriends={spares} />;
};

for (const dev of ["phone", "desk"] as const) {
  const d = dev[0];
  deckPage(`k${d}-consider`, dev, "tuning", consider, dev === "phone" ? 1400 : 1100);
  deckPage(`k${d}-topoff`, dev, "decklist", topOff, dev === "phone" ? 1300 : 1000);
  page(`k${d}-decks3`, dev, "/decks", decks(DECKS3), dev === "phone" ? 1200 : 900);
  page(`k${d}-decks1`, dev, "/decks", decks(DECKS1), dev === "phone" ? 900 : 700);
  page(`k${d}-up2`, dev, "/precons/x", preconBg, dev === "phone" ? 844 : 900, upgradeSheet({ "Muddle, the Ever-Changing": ["gameChanger", "tutor"], "Rootha, Mastering the Moment": ["extraTurns"] }));
  page(`k${d}-up1`, dev, "/precons/x", preconBg, dev === "phone" ? 844 : 900, upgradeSheet({ "Muddle, the Ever-Changing": ["tutor"] }));
  page(`k${d}-cart`, dev, "/decks/shopping", cart(true), dev === "phone" ? 1100 : 900);
  page(`k${d}-cart1`, dev, "/decks/shopping", cart(false), dev === "phone" ? 1000 : 900);
}
writeFileSync("dz/frames-more.json", JSON.stringify(frames));
console.log("ok", frames.length);
