import * as React from "react";
import { createRoot } from "react-dom/client";
import { CreatePreFilled } from "@/components/decks/create-pre-filled";
import { NavRail, TabBar, MobileHeader } from "@/components/shell/nav";
import { CardSearchRoot } from "@/components/card-search/card-search";
import { HelpRoot } from "@/components/help/help-root";
const FIX: any = (window as any).FIX; FIX.path = "/decks/new";
const G = globalThis as any; G.__WIDE = (FIX.w ?? 390) >= 768; G.__AV = { initials: "HH", art: null };
const ART = "http://app.local/art/";
const guided: any = { v2: true, strategies: [], allowance: { used: 0, limit: 3, reopensAt: null, nextAt: null, payments: true, pack: 21, paidUsedToday: 0, paidLimit: 60 } };
const ring = { oracleId: "ring", name: "The One Ring", imageUri: ART + "c-the-one-ring.jpg", owned: false, held: null, price: { kind: "priced", cents: 10700 } };
const read = {
  themes: [{ label: "Landfall", key: "landfall", cardWord: null, target: 12, why: "" }, { label: "Charge counters", key: null, cardWord: null, target: 10, why: "" }],
  notes: ["Landfall and Station both add charge counters.", "At 16 counters it flies, attacks and draws cards."],
  notesShort: ["Landfall and Station both add charge counters", "At 16 counters it flies, attacks and draws"],
};
G.__act = {
  guidedOfferAction: async () => guided,
  handOffBracketReach: async () => ({ target: 3, permits: [1, 2], placed: [], buy: { cards: [ring], cents: 10700, overBudget: false, overCents: 0, raisedBudgetCents: null, budgetLeftCents: null, selectedBuys: [] } }),
  readCommanderReadAction: async () => ({ at: FIX.fail ? "failed" : "read", read, intro: { seen: true, art: ART + "a-starship-enterprise.jpg" } }),
};
const themes = FIX.none ? [] : [{ slug: "lands-matter", label: "Lands Matter", pct: 14 }, { slug: "landfall", label: "Landfall", pct: 8 }];
const handOff: any = {
  answers: { themes, themeJoin: "all", sets: [], pool: "any", card: null, cardUnread: false, budgetDollars: null, bracket: 3 },
  create: { themes: themes.map((t) => t.label), themeJoin: "all", sets: [], pool: "any", cardOracleId: null, budgetDollars: null, bracket: 3, bracketBuys: false },
  resultsHref: "#", changeHref: "#", drawBlock: true, words: "", readReach: true,
};
function Page() {
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  const door: any = { adminDoor: false, adminEnv: null, credits: { kind: "credits", label: "24 credits", line: null, hollow: false }, face: { name: "H", art: ART + "a-starship-enterprise.jpg", commander: null } };
  return (
    <CardSearchRoot userId="u1"><HelpRoot>
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} openLock={null as any} theme="amonkhet" {...door} friendsMoment={false} badges={badges} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme="amonkhet" {...door} />
        <main className="relative flex min-w-0 flex-1 flex-col">
          <CreatePreFilled oracleId="ent" name="Starship Enterprise" typeLine="Legendary Artifact — Spacecraft" colorIdentity={[]} imageUri={ART + "c-starship-enterprise.jpg"} guided={guided} handOff={handOff} />
        </main>
      </div>
      <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
    </div>
    </HelpRoot></CardSearchRoot>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
