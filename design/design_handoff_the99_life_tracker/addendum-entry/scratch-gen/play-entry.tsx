import { createRoot } from "react-dom/client";
import { PlaySurface } from "../src/components/tracker/play-surface";
import { named } from "../src/lib/person-name/mint";
const W = window as any;
const n = W.__N ?? 4;
const SEATS: any[] = [
  { seat: 1, you: true, name: "You", art: "art/a-ashling.jpg", partnerArt: null, commander: "Ashling, the Limitless", partner: null, deck: "Ashen Banner Parade" },
  { seat: 2, you: false, name: named("Colin"), art: "art/crop-ghalta.jpg", partnerArt: null, commander: "Ghalta, Primal Hunger", partner: null, deck: named("Stompy Ghalta") },
  { seat: 3, you: false, name: named("Maya"), art: "art/crop-jace.jpg", partnerArt: null, commander: "Jace, Vryn's Prodigy", partner: null, deck: named("Mind Games") },
  { seat: 4, you: false, name: named("Sam"), art: null, partnerArt: null, commander: "", partner: null, deck: null },
];
const seats: any[] = W.__FRIENDS ? SEATS : [
  { seat: 1, you: true, name: "You", art: W.__ART === null ? null : "art/a-ashling.jpg", partnerArt: null, commander: W.__ART === null ? "" : "Ashling, the Limitless", partner: null, deck: W.__ART === null ? null : "Ashen Banner Parade" },
  ...Array.from({ length: n - 1 }, (_, i) => ({ seat: i + 2, you: false, name: named(`Player ${i + 2}`), art: null, partnerArt: null, commander: "", partner: null, deck: W.__GUESTDECK ?? null })),
];
createRoot(document.getElementById("root")!).render(
  <PlaySurface tableId="quick-1" roster="r" expiresAt={Date.now() + 8 * 3600_000} seats={seats} backHref="/" logHref={W.__LOG ?? "/decks/d1?tab=games"} podName={W.__POD ?? "Game"} />
);
