import { createRoot } from "react-dom/client";
import { SetupSheet } from "../src/components/rule-zero/setup-sheet";
import { named } from "../src/lib/person-name/mint";
const W = window as any;
const deck = (id: string, name: string, cmd: string, art: string) => ({ deckId: id, name, commanderName: cmd, artCropUri: `art/${art}.jpg` });
const fr = (id: string, name: string, art: string | null, decks: any[]) => ({ publicId: id, displayName: named(name), commander: art ? { oracleId: id, name, artCropUri: `art/${art}.jpg` } : null, kind: decks.length ? "hasDecks" : "noDecks", isOwner: false, decks, start: decks[0]?.deckId ?? null });
const members: any[] = [
  { publicId: "me", displayName: "You", commander: { oracleId: "a", name: "Ashling", artCropUri: "art/a-ashling.jpg" }, kind: "you", isOwner: false, decks: [deck("d1", "Ashen Banner Parade", "Ashling, the Limitless", "a-ashling"), deck("d2", "Giada's Choir", "Giada, Font of Hope", "a-giada")], start: "d1" },
  fr("p1", "Colin", "face-ghalta", [deck("c1", named("Stompy Ghalta") as any, "Ghalta, Primal Hunger", "crop-ghalta"), deck("c2", named("Gisa's Graveyard") as any, "Gisa, the Hellraiser", "crop-gisa")]),
  fr("p2", "Maya", "face-jace", [deck("m1", named("Mind Games") as any, "Jace, Vryn's Prodigy", "crop-jace")]),
  fr("p3", "Rui", "face-sai", [deck("r1", named("Thopter Shop") as any, "Sai, Master Thopterist", "crop-sai")]),
  fr("p4", "Priya", "face-zimone", [deck("z1", named("Counting Lands") as any, "Zimone, Mystery Unraveler", "crop-zimone")]),
  fr("p6", "Max", null, []),
  ...(W.__GUEST ? [{ publicId: "g1", displayName: named(W.__GUEST), commander: null, kind: "noDecks", isOwner: false, decks: [], start: null, guest: true }] : []),
];
createRoot(document.getElementById("root")!).render(
  <SetupSheet setup={{ podId: "", podName: named(""), owner: null, members } as any} onClose={() => {}} onSave={async () => ({ ok: true, tableId: "x" }) as any} onDone={() => {}} />
);
