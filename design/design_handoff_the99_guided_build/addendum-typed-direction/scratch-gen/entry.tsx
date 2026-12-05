import * as React from "react";
import { createRoot } from "react-dom/client";
import { GuidedSheet } from "@/components/decks/guided/guided-sheet";
import { GuidedRunDialog } from "@/components/decks/guided/guided-run-view";
import { NO_CARRY, type CarryIn } from "@/lib/guided/carry-in";

const FIX: any = (window as any).FIX;
const S = (key: string, label: string, blurb: string, names: string[]) => ({ key, label, blurb, backing: names.map((n, i) => ({ oracleId: key + i, name: n })) }) as any;
const STRATS = [
  S("typal:Pirate", "Pirates", "Pirates attack, loot and pay you Treasure for it. The deck goes wide with them and swings every turn.", ["Dire Fleet Ravager", "Ruthless Knave", "Fell Flagship", "Spectral Sailor", "Malcolm, Keen-Eyed Navigator", "Admiral Beckett Brass", "Kitesail Freebooter", "Siren Stormtamer", "Francisco, Fowl Commander"]),
  S("theft", "Theft", "Takes the table's best cards for your own: stolen creatures, spells cast from their libraries.", ["Hostage Taker", "Thief of Sanity", "Gonti, Lord of Luxury", "Agent of Treasons", "Dack's Duplicate"]),
  S("treasure", "Treasure", "Makes Treasure every turn and spends it on bigger turns than your mana should allow.", ["Smothering Tithe", "Pitiless Plunderer", "Revel in Riches", "Tireless Provisioner"]),
];
const TAGGED = "sharks and pirates, steal the table’s best threats with [[3f6c2a1e-8b2d-4c3a-9e1f-2a7b5c9d0e11|Hostage Taker]] and keep them";
const HMC = "something sneaky that steals from the table, pirates if it can";
const LONG = "sharks and pirates. I want a crew that sails in sideways, steals the best thing on each board and turns it on its owner. Lean on the cards that take control of creatures for good, not for a turn, and on the ones that cast spells from other libraries. Sharks where blue has them, pirates everywhere else. Keep the curve low so the crew is out by turn four and attacking by five. No infinite combos and no mass land destruction: my table plays casual and I want them to enjoy losing their stuff. Some card draw that rewards attacking would be nice, and a couple of ways to protect the crew from a board wipe. I would rather the deck feels like a raid than a lock. If a card does both stealing and attacking, it goes in first. Treasure is fine as a side dish but should not be the plan, and please keep the wheel effects out entirely, along with extra turn spells.".slice(0, 800);
const words = FIX.words === "tag" ? TAGGED : FIX.words === "hmc" ? HMC : FIX.words === "long" ? LONG : FIX.words === "short" ? "sharks and pirates" : "";
const carry: CarryIn = FIX.carry ? { ...NO_CARRY, strategyKey: "typal:Pirate", bracket: 3, poolMode: "owned", direction: HMC } : NO_CARRY;

function Backdrop() {
  return (
    <div className="flex flex-1 flex-col gap-[14px] p-[24px]" aria-hidden>
      <div className="h-[28px] w-[60%] rounded-[6px] bg-[color:var(--surface)]" />
      <div className="h-[180px] rounded-[12px] bg-[color:var(--surface)]" />
      <div className="h-[120px] rounded-[12px] bg-[color:var(--surface)]" />
    </div>
  );
}

function Sheet() {
  const [dir, setDir] = React.useState(FIX.carry ? HMC : words);
  return (
    <GuidedSheet
      commanderName="Don Andres" deckName="Don Andres" strategies={STRATS} carry={carry} extraKept={[]} keeps={[]}
      pending={false} onConfirm={() => {}} onClose={() => {}}
      direction={dir} onDirection={setDir}
    />
  );
}

function Run() {
  const run: any = {
    id: "r1", state: FIX.run, strategyKey: "typal:Pirate", strategyLabel: "Pirates", createdAt: new Date(Date.now() - 5000),
    pairs: Array.from({ length: FIX.run === "short" ? 7 : 15 }, (_, i) => ({ addId: "a" + i })), buyTotalCents: null,
    bracketBefore: 2, bracketAfter: 3, bracketTarget: 3, poolMode: "owned", budgetCents: null, kept: [], errorClass: null,
    direction: words || null,
  };
  return <GuidedRunDialog deckId="d1" deckName="Don Andres" g={{ run, starting: false, refused: false, retry: () => {} }} onClose={() => {}} />;
}

createRoot(document.getElementById("root")!).render(<><Backdrop />{FIX.run ? <Run /> : <Sheet />}</>);
