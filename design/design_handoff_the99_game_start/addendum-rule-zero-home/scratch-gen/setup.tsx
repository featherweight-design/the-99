import { createRoot } from "react-dom/client";
import { PlaySurface } from "../src/components/tracker/play-surface";
import { named } from "../src/lib/person-name/mint";
const seats: any[] = [
  { seat: 1, you: true, name: "You", art: "art/ghalta-stompy.jpg", partnerArt: null, commander: "Ghalta, Primal Hunger", partner: null, deck: "Ghalta Stompy" },
  { seat: 2, you: false, name: named("Colin"), art: "art/zimone-combo.jpg", partnerArt: null, commander: "Zimone, Infinite Analyst", partner: null, deck: named("Zimone Combo") },
  { seat: 3, you: false, name: named("Peter"), art: "art/ashling-elementals.jpg", partnerArt: null, commander: "Ashling, the Limitless", partner: null, deck: named("Ashling Elementals") },
  { seat: 4, you: false, name: named("Max"), art: "art/gisa-zombies.jpg", partnerArt: null, commander: "Ghoulcaller Gisa", partner: null, deck: named("Gisa Zombies") },
  { seat: 5, you: false, name: "Sam Ortiz", art: null, partnerArt: null, commander: "", partner: null, deck: null, guest: true },
];
createRoot(document.getElementById("root")!).render(
  <PlaySurface tableId="table-1" roster="r" expiresAt={Date.now() + 7 * 3600_000} seats={seats} backHref="/friends/table/table-1" logHref="/decks/d1?tab=games" podName={null as any} />
);
