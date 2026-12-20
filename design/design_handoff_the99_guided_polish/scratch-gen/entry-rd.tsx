import * as React from "react";
import { createRoot } from "react-dom/client";
import { GuidedRunDialog } from "@/components/decks/guided/guided-run-view";
import { ZoneProvider } from "@/components/zone-context";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
const FIX: any = (window as any).FIX;
const words = "I want this deck to leverage the best of elves across Green, Blue, and Black colors. Leverage what's on my collection, even if it's in another deck. If I don't own a card, buy it.";
const run: any = { id: "g1", state: "done", strategyKey: "elves", strategyLabel: "Elves", createdAt: new Date(Date.now() - 300000), pairs: Array.from({ length: 14 }, (_, i) => ({ addId: "a" + i, cutId: "c" + i })),
  buyTotalCents: 6420, bracketBefore: 3, bracketAfter: 4, bracketTarget: 4, poolMode: "budget", budgetCents: 20000, kept: [], direction: words, errorClass: null,
  heldBuys: { count: 4, decks: ["Elves"] },
  ...(FIX.prop ? { built: [{ kind: "foundation", n: 58, buy: 0 }, { kind: "best", n: 27, buy: 15 }, { kind: "guided", n: 14, buy: 6 }],
    plan: { stages: [
      "Make mana early with [[Llanowar Elves]] and the other one-drop Elves, so the deck is casting four- and five-drops by turn three.",
      "Go wide: [[Elvish Archdruid]] and the lords turn every Elf into more mana and more bodies, while Thranduil makes each one bigger.",
      "Win in one swing: [[Ezuri, Renegade Leader]] pumps the whole board, and Thranduil puts lost Elves back in play for the next attack.",
    ], cards: {
      "llanowar elves": { oracleId: "o1", name: "Llanowar Elves", imageUri: "art/c-llanowar-elves.jpg" },
      "elvish archdruid": { oracleId: "o2", name: "Elvish Archdruid", imageUri: "art/c-elvish-archdruid.jpg" },
      "ezuri, renegade leader": { oracleId: "o3", name: "Ezuri, Renegade Leader", imageUri: "art/c-ezuri-renegade-leader.jpg" },
    } } } : {}) };
const g: any = { run, retry: () => {}, starting: false, refused: false };
createRoot(document.getElementById("root")!).render(<ZoneProvider zone="America/Chicago"><CardDetailProvider fetchCard={async () => null}><div className="min-h-dvh"><GuidedRunDialog deckId="d1" deckName="Thranduil" g={g} onClose={() => {}} /></div></CardDetailProvider></ZoneProvider>);
