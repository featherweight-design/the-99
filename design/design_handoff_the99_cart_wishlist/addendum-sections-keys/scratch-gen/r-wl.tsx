// Wishlist sections + keys on Collection's grid (2026-11-28): the shipped shell and Wishlist tab, SSR'd with the
// shipped CSS, with this round's proposal applied in src. Frames: dz/frames/<id>.html.
import { writeFileSync, mkdirSync } from "node:fs";
import { shell } from "./shell";
import { CollectionPlaceHead } from "../src/components/collection/collection-place-head";
import { WishlistView } from "../src/components/wishlist/wishlist-view";
import { named } from "../src/lib/person-name/mint";
mkdirSync("dz/frames", { recursive: true });
const G = globalThis as any;
const NOW = new Date("2026-11-28T03:00:00Z");
let seq = 0;
const T = (name: string, f: string, want: number, have: number, cents: number, source: "hand" | "deck" = "hand", deckIds: string[] = []) => ({
  oracleId: `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`, name, imageUri: `art/${f}.jpg`, want, have,
  addedAt: new Date(NOW.getTime() - seq * 3600_000).toISOString(), line: { price: `$${(cents / 100).toFixed(2)}`, printing: null }, price: null, source, deckIds,
});
const DECKS = [{ id: "d1", name: "Saltmarsh Reclamation" }, { id: "d2", name: "Lanternlight Tinkers" }, { id: "d3", name: "Hollow Oak Hours" }];
const C = {
  lath: T("Lathliss, Dragon Queen", "lathliss", 1, 0, 1299), zim: T("Zimone, Infinite Analyst", "zimone", 1, 0, 499),
  giada: T("Giada, Font of Hope", "giada", 2, 1, 350), doom: T("Doctor Doom, King of Latveria", "doom", 1, 0, 1899),
  gisa: T("Ghoulcaller Gisa", "gisa", 1, 0, 299, "deck", ["d1"]), dina: T("Dina, Essence Brewer", "dina", 1, 0, 59, "deck", ["d1"]),
  ash: T("Ashling, the Limitless", "ashling", 1, 0, 649, "deck", ["d1"]), sai: T("Sai, Master Thopterist", "sai", 2, 0, 249, "deck", ["d1", "d2"]),
  quin: T("Quintorius, History Chaser", "quintorius", 1, 0, 189, "deck", ["d2"]), kil: T("Killian, Decisive Mentor", "killian", 1, 0, 129, "deck", ["d2"]),
  zada: T("Zada, Hedron Grinder", "zada", 1, 0, 99, "deck", ["d2"]), ghalta: T("Ghalta, Primal Hunger", "ghalta", 1, 0, 1450, "deck", ["d3"]),
  miku: T("Miku, Song of the People", "miku", 1, 0, 349, "deck", ["d3"]), rootha: T("Rootha, Mastering the Moment", "rootha", 1, 0, 79, "deck", ["d3"]),
  jace: T("Jace, the Mind Sculptor", "jace", 1, 0, 2999, "deck", ["d3"]), tch: T("T'Challa, Wakanda Forever", "tchalla", 1, 0, 199, "deck", ["d3"]),
  ool: T("Ool, Dragon of the Deep", "ool", 1, 0, 159, "deck", ["d3"]),
};
const ALL = Object.values(C);
const friend = (n: string) => ({ publicId: "p-" + n, displayName: named(n), commander: null });
const spare = (t: any, n: string) => ({ oracleId: t.oracleId, friend: friend(n), spare: 1 });
const ask = (t: any, n: string, state: string) => ({ id: "a" + t.oracleId, oracleId: t.oracleId, holder: { publicId: "p-" + n, displayName: named(n) }, state, daysLeft: 5, createdAt: NOW.toISOString(), answeredAt: null });
const head = <CollectionPlaceHead stats={{ totalCards: 4004, uniqueCards: 3003 }} lastUpdatedLabel="Nov 26" editEnabled historyHasEntries wishlistEnabled />;
const frames: any[] = [];
function frame(id: string, dev: "phone" | "desk", opts: { folded?: string[]; spares?: any[]; asks?: any[]; tiles?: any[]; decks?: any; vh?: number }) {
  G.__VW = dev === "desk" ? 1300 : 390;
  G.__SPARES = opts.spares ?? null; G.__ASKS = opts.asks ?? null;
  G.__STORE = { "the99.wishlist.folded": JSON.stringify(opts.folded ?? []) };
  const html = shell(<>{head}<WishlistView tiles={(opts.tiles ?? ALL) as any} notices={[]} hasFriend decks={opts.decks === undefined ? DECKS : opts.decks} /></>, "/collection/wishlist");
  writeFileSync(`dz/frames/${id}.html`, html);
  frames.push({ id, dev, vh: opts.vh });
}
const SP3 = [spare(C.giada, "Colin"), spare(C.sai, "Peter"), spare(C.miku, "Max")];
const ASK2 = [ask(C.sai, "Peter", "open"), ask(C.miku, "Max", "yes")];
for (const dev of ["phone", "desk"] as const) {
  const d = dev[0];
  frame(`w${d}-open`, dev, { spares: SP3, asks: ASK2, vh: dev === "phone" ? 2300 : 1500 });
  frame(`w${d}-mixed`, dev, { spares: [spare(C.giada, "Colin")], folded: ["d1"], vh: dev === "phone" ? 1900 : 1200 });
  frame(`w${d}-folded`, dev, { spares: SP3, asks: [ask(C.sai, "Peter", "open")], folded: ["hand", "d1", "d2", "d3"], vh: dev === "phone" ? 844 : 860 });
}
writeFileSync("dz/frames-wl.json", JSON.stringify(frames));
console.log("ok", frames.length);
