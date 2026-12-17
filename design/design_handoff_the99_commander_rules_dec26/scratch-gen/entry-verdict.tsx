import * as React from "react";
import { createRoot } from "react-dom/client";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { VerdictBlock } from "@/components/decks/verdict-block";
import { BracketClimb } from "@/components/decks/bracket-climb";
import { FindingsBlock } from "@/components/decks/findings-block";
import { AllBracketsSheet } from "@/components/decks/all-brackets-sheet";
import { slotDeck } from "@/lib/bracket/slot";
import { COMMANDER, deckProfile, profileCard } from "@/components/decks/__fixtures__/deck-profile";

const FIX: any = (window as any).FIX;
const c = (id: string, name: string) => profileCard(id, name);
const gcs = (...cs: [string, string][]) => ({ cards: [COMMANDER, ...cs.map(([i, n]) => c(i, n))], gameChangerIds: new Set(cs.map(([i]) => i)) });
const combo = (a: string, b: string) => ({ variantId: "v1", cards: [{ oracleId: a, name: a }, { oracleId: b, name: b }], produces: ["Win the game"], bracketTag: "casual", usesCommander: false, manaValueNeeded: null, manaNeeded: null, steps: null, notablePrerequisites: null });
const DECKS: Record<string, () => any> = {
  // Three Game Changers, one of them fast mana: Clash before, High-Power now.
  fast3: () => deckProfile(gcs(["mv", "Mana Vault"], ["rs", "Rhystic Study"], ["cr", "Cyclonic Rift"])),
  // Four fast mana: past the High-Power cap.
  fast4: () => deckProfile(gcs(["mv", "Mana Vault"], ["md", "Mox Diamond"], ["at", "Ancient Tomb"], ["cm", "Chrome Mox"], ["rs", "Rhystic Study"])),
  // Seven Game Changers, none fast mana.
  gc7: () => deckProfile(gcs(["rs", "Rhystic Study"], ["cr", "Cyclonic Rift"], ["sm", "Smothering Tithe"], ["dt", "Demonic Tutor"], ["ff", "Fierce Guardianship"], ["ee", "Enlightened Tutor"], ["tf", "The One Ring"])),
  // A two-card combo with no Game Changers.
  combo: () => deckProfile({ cards: [COMMANDER, c("Exquisite Blood", "Exquisite Blood"), c("Sanguine Bond", "Sanguine Bond")], twoCardCombos: [combo("Exquisite Blood", "Sanguine Bond") as any] }),
  // One extra-turn card.
  turn1: () => deckProfile({ cards: [COMMANDER, c("tw", "Time Warp")], extraTurnFlags: new Map([["tw", ["oracle_rule"] as any]]) }),
};

function Body() {
  if (FIX.view === "sheet") return <AllBracketsSheet onClose={() => {}} />;
  const profile = DECKS[FIX.deck]();
  const verdict = slotDeck(profile);
  (window as any).__permits = verdict.permits.join(",");
  return (
    <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-[18px] p-[20px]">
      <VerdictBlock analyzedAt={new Date().toISOString()} verdict={verdict} profile={profile} />
      <BracketClimb verdict={verdict} profile={profile} locked={new Set()} art={new Map()} />
      {FIX.findings ? <FindingsBlock profile={profile} art={new Map()} /> : null}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<CardDetailProvider fetchCard={async () => null}><Body /></CardDetailProvider>);
