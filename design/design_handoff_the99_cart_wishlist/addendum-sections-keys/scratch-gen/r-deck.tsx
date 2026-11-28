// Keys round (2026-11-28): the deck page (All and Shopping), with the proposal applied in src.
import { writeFileSync, mkdirSync } from "node:fs";
import type { ReactNode } from "react";
import { shell } from "./shell";
import { SpineMobile } from "../src/components/decks/spine-mobile";
import { SpineDesktop } from "../src/components/decks/spine-desktop";
import { BuilderTabs } from "../src/components/decks/builder-tabs";
import { builderTabSpecs } from "../src/lib/decks/builder-tab-specs";
import { CardDetailContext } from "../src/components/cards/card-detail-context";
import { projected } from "../src/lib/demo/projected";
import { Decklist } from "../src/components/decks/decklist";
import { recommendedMix } from "../src/lib/decks/mix";
import { GotItContext } from "../src/components/decks/got-it-context";
import { SwapToolsContext } from "../src/lib/swaps/context";
import { FriendSparesProvider } from "../src/components/social/spare-markers";
import { named } from "../src/lib/person-name/mint";

mkdirSync("dz/frames", { recursive: true });
const G = globalThis as any;
const CTX: any = new Proxy({}, { get: (_t, k) => (k === "then" ? undefined : () => undefined) });
const P: any = projected();
const D = P.decks.played;
const deck: any = { id: "d1", name: D.deckName, intent: null, commander: { ...D.commander, artCropUri: "art/a-ashling.jpg", imageUri: "art/c-ashling.jpg" }, partner: null };
const frames: any[] = [];
const ONLY = process.argv[2];
export function deckPage(id: string, dev: "phone" | "desk", view: string, body: ReactNode, vh?: number) {
  if (ONLY && !id.includes(ONLY)) return;
  G.__VW = dev === "desk" ? 1300 : 390;
  const tabs = builderTabSpecs({ built: 99, suggestionCount: 40, gameCount: 6, versionCount: 3 } as any);
  const p: any = { deck, counts: { built: 99, ownedCount: 93, toBuyCount: 6 }, status: "Built" as const, onExport: () => {} };
  const html = shell(
    <CardDetailContext.Provider value={CTX}>
      <div className="flex flex-col min-h-dvh" style={{ background: "var(--bg)" }}>
        <SpineDesktop {...p} /><SpineMobile {...p} />
        <BuilderTabs tabs={tabs} view={view as any} onViewChange={() => {}} />
        {body}
      </div>
    </CardDetailContext.Provider>, "/decks/d1");
  writeFileSync(`dz/frames/${id}.html`, html);
  frames.push({ id, dev, vh });
}
// The played deck's cards, with a few unowned (buy), one proxied and one locked, so the key draws its conditional entries.
const cards = D.cards.map((c: any, i: number) => ({ ...c, owned: i % 17 === 5 ? false : c.owned, proxied: i === 9 ? true : c.proxied, locked: i === 12 ? true : c.locked, price: i % 17 === 5 || !c.owned ? { cents: [349, 1299, 89, 645, 250, 1899][i % 6], foilCents: null, etchedCents: null, asOf: new Date("2026-11-27") } : c.price }));
const mix = recommendedMix(null, false, "nonland" as any);
const list = (filter: "all" | "shopping") => (
  <Decklist mix={mix} deckId="d1" cards={cards} unresolvedRows={[]} commanderOracleId={deck.commander.oracleId} commander={deck.commander} partner={null}
    deckOracleIds={cards.map((c: any) => c.oracleId)} built={99} bodySize={99} filter={filter} grouping="type" onFilterChange={() => {}} onGroupingChange={() => {}}
    newestAsOf={new Date("2026-11-27")} shoppingFigures={Object.fromEntries(cards.filter((c: any) => !c.owned).map((c: any, i: number) => [c.oracleId, [349, 1299, 89, 645, 250, 1899][i % 6]]))} onLockModeChange={() => {}} />
);
const gotIt: any = { deckId: "d1", openFor: null, pending: false, open() {}, held: new Map(), undoing: new Set(), clearHeld() {} };
const tools: any = new Proxy({ deckId: "d1", deckName: "x", storedLimitCents: 500, limitCents: 500, receipts: [], standIns: null, standInsFromCard: false }, { get: (t: any, k) => (k in t ? t[k] : k === "then" ? undefined : () => undefined) });
const shopIds = () => cards.filter((c: any) => !c.owned).map((c: any) => c.oracleId);
const shopping = (spares: boolean) => {
  const ids = shopIds();
  G.__SPARES = spares ? [{ oracleId: ids[0], friend: { publicId: "p-c", displayName: named("Colin"), commander: null }, spare: 1 }, { oracleId: ids[1], friend: { publicId: "p-p", displayName: named("Peter"), commander: null }, spare: 1 }] : null;
  G.__ASKS = spares ? [{ id: "a1", oracleId: ids[1], holder: { publicId: "p-p", displayName: named("Peter") }, state: "open", daysLeft: 5, createdAt: "2026-11-27T00:00:00Z", answeredAt: null }] : null;
  return (
    <FriendSparesProvider oracleIds={ids} newestAsOf={null} requests deckId="d1">
      <GotItContext.Provider value={gotIt}><SwapToolsContext.Provider value={tools}>{list("shopping")}</SwapToolsContext.Provider></GotItContext.Provider>
    </FriendSparesProvider>
  );
};
for (const dev of ["phone", "desk"] as const) {
  const d = dev[0];
  deckPage(`k${d}-deck-all`, dev, "decklist", list("all"), dev === "phone" ? 1300 : 1000);
  deckPage(`k${d}-deck-shop`, dev, "decklist", shopping(true), dev === "phone" ? 1300 : 1000);
}
writeFileSync("dz/frames-deck.json", JSON.stringify(frames));
console.log("ok", frames.length, cards.length);
