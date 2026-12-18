import * as React from "react";
import { createRoot } from "react-dom/client";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { VerdictBlock } from "@/components/decks/verdict-block";
import { BracketClimb } from "@/components/decks/bracket-climb";
import { FindingsBlock } from "@/components/decks/findings-block";
import { ReceiptModal } from "@/components/decks/receipt-modal";
import { findings } from "@/lib/bracket/findings";
import { slotDeck } from "@/lib/bracket/slot";
import { deckProfile, profileCard } from "@/components/decks/__fixtures__/deck-profile";
import CARDS from "./cards.json";
import COMBOS from "./combos.json";

const FIX: any = (window as any).FIX;
const C: any = CARDS;
const card = (n: string) => profileCard(C[n].oracleId, C[n].name);
const art = new Map(Object.values(C).map((c: any) => [c.oracleId, { name: c.name, imageUri: c.img }]));
const combo = (first: string, live: any) => {
  const c: any = (COMBOS as any[]).find((x) => x.cards.some((k: any) => k.name === first));
  return { ...c, usesCommander: false, live };
};
const PROP = FIX.tree === "prop";
function deck(id: string) {
  if (id === "A") {
    const g = combo("Gilraen, Dúnedain Protector", { state: "missing", need: "mana", subject: null });
    const p = deckProfile({ cards: [card("Éowyn, Shieldmaiden"), card("Gilraen, Dúnedain Protector"), card("Village Bell-Ringer")], commanderOracleIds: [C["Éowyn, Shieldmaiden"].oracleId], identity: ["R", "U", "W"], twoCardCombos: PROP ? [] : [g] } as any);
    if (PROP) (p.brackets as any).notLiveCombos = [g];
    return p;
  }
  const eb = combo("Exquisite Blood", { state: "met", need: "gainLife", cards: [card("Soul Warden")] });
  const bc = combo("Bloodchief Ascension", { state: "unchecked" });
  const at = combo("Archangel of Thune", { state: "missing", need: "lifelink", subject: "Walking Ballista" });
  const names = ["Karlov of the Ghost Council", "Exquisite Blood", "Sanguine Bond", "Soul Warden", "Bloodchief Ascension", "Mindcrank", "Archangel of Thune", "Walking Ballista"];
  const p = deckProfile({ cards: names.map(card), commanderOracleIds: [C["Karlov of the Ghost Council"].oracleId], identity: ["W", "B"], twoCardCombos: PROP ? [eb, bc] : [eb, bc, at] } as any);
  if (PROP) (p.brackets as any).notLiveCombos = [at];
  return p;
}
function Body() {
  const profile = deck(FIX.deck);
  const verdict = slotDeck(profile);
  if (FIX.view === "receipt") {
    const f = findings(profile).find((x) => x.id === "twoCardCombos")!;
    return <ReceiptModal finding={f} art={art} onClose={() => {}} />;
  }
  return (
    <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-[18px] p-[20px] max-md:p-[10px]">
      <VerdictBlock analyzedAt={new Date().toISOString()} verdict={verdict} profile={profile} />
      {FIX.climb === false ? null : <BracketClimb verdict={verdict} profile={profile} locked={new Set()} art={art} />}
      <FindingsBlock profile={profile} art={art} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<CardDetailProvider fetchCard={async () => null}><Body /></CardDetailProvider>);
