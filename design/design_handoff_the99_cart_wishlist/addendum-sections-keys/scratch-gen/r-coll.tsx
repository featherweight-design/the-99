import { writeFileSync, mkdirSync } from "node:fs";
import { shell } from "./shell";
import { CollectionPlaceHead } from "../src/components/collection/collection-place-head";
import { CollectionBrowser } from "../src/components/collection/browser";
import { CardDetailProvider } from "../src/components/cards/card-detail-provider";
import { ZoneProvider } from "../src/components/zone-context";
mkdirSync("dz/frames", { recursive: true });
const G = globalThis as any;
const c = (oracleId: string, name: string, img: string, ci: string[], typeLine: string, rarity: any, over: any = {}) => ({
  oracleId, name, quantity: 1, colorIdentity: ci, typeLine, setCodes: ["CMM"], setCounts: [["CMM", 1]], primarySetCode: "CMM",
  rarity, cmc: 3, manaCost: null, oracleText: null, keywords: [], imageUri: `art/${img}.jpg`, printedName: null, layout: "normal", ...over,
});
const CARDS: any[] = [
  c("o1", "Lathliss, Dragon Queen", "lathliss", ["R"], "Legendary Creature", "mythic"),
  c("o2", "Zimone, Infinite Analyst", "zimone", ["G", "U"], "Legendary Creature", "mythic"),
  c("o3", "Giada, Font of Hope", "giada", ["W"], "Legendary Creature", "mythic"),
  c("o4", "Doctor Doom, King of Latveria", "doom", ["U", "B", "R"], "Legendary Creature", "mythic", { facts: ["gameChanger"] }),
  c("o5", "Sai, Master Thopterist", "sai", ["U"], "Legendary Creature", "mythic"),
  c("o6", "Quintorius, History Chaser", "quintorius", ["R", "W"], "Legendary Creature", "mythic"),
  c("o7", "Killian, Decisive Mentor", "killian", ["W", "B"], "Legendary Creature", "mythic", { facts: ["tutor"] }),
  c("o8", "Zada, Hedron Grinder", "zada", ["R"], "Legendary Creature", "mythic"),
  c("o9", "Ghalta, Primal Hunger", "ghalta", ["G"], "Legendary Creature", "mythic"),
  c("o10", "Miku, Song of the People", "miku", ["G", "W"], "Legendary Creature", "mythic"),
  c("o11", "Rootha, Mastering the Moment", "rootha", ["U", "R"], "Legendary Creature", "mythic"),
  c("o12", "Ghoulcaller Gisa", "gisa", ["B"], "Legendary Creature", "mythic"),
];
const fad = { hasDeck: true, closed: true, illegal: [] } as any;
const frames: any[] = [];
for (const dev of ["phone", "desk"] as const) {
  G.__VW = dev === "desk" ? 1300 : 390; G.__SEARCH = "";
  const id = (process.env.PFX ?? "") + `kc-${dev[0]}`;
  writeFileSync(`dz/frames/${id}.html`, shell(
    <ZoneProvider zone="America/Denver">
      <CollectionPlaceHead stats={{ totalCards: 1842, uniqueCards: 1203 }} lastUpdatedLabel="Updated 2 days ago" editEnabled historyHasEntries wishlistEnabled />
      <CardDetailProvider fetchCard={async () => null}>
        <CollectionBrowser cards={CARDS} ownedSets={[{ code: "CMM", name: "Commander Masters", releasedAt: "2023-08-04" } as any]} availabilityOk findADeck={fad} viewHint={{ stored: null, wide: dev === "desk" }} />
      </CardDetailProvider>
    </ZoneProvider>, "/collection"));
  frames.push({ id, dev, vh: dev === "phone" ? 1000 : 900 });
}
writeFileSync("dz/frames-coll.json", JSON.stringify(frames));
console.log("ok");
