// Walkthrough follow-ups (account 2, 2026-12-02): shared shell + deck fixture for SSR boards.
import { renderToString } from "react-dom/server";
import { writeFileSync, mkdirSync } from "node:fs";
import type { ReactNode } from "react";
import { NavRail, TabBar, MobileHeader } from "../src/components/shell/nav";
import { CardDetailProvider } from "../src/components/cards/card-detail-provider";

mkdirSync("dz/frames", { recursive: true });
export const G = globalThis as any; G.__EAGER = true;
export const frames: any[] = [];
const ONLY = process.argv[2];
export function app(id: string, dev: "phone" | "desk", path: string, main: () => ReactNode, opts: { vh?: number; scroll?: number; full?: boolean; js?: string; bare?: boolean } = {}) {
  if (ONLY && !id.includes(ONLY)) return;
  G.__WIDE = dev === "desk"; G.__PATH = path; G.__AV = { initials: "WC", art: null };
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  const door: any = { adminDoor: false, adminEnv: null, credits: null };
  let html: string;
  try {
    html = renderToString(
      <CardDetailProvider fetchCard={async () => null}>
        {opts.bare ? main() : (
        <div className="flex min-h-dvh flex-1">
          <NavRail locked={false} openLock={null as any} theme="amonkhet" {...door} friendsMoment={false} badges={badges} />
          <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
            <MobileHeader theme="amonkhet" {...door} />
            <main className="relative flex min-w-0 flex-1 flex-col">{main()}</main>
          </div>
          <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
        </div>)}
      </CardDetailProvider>,
    );
  } catch (e) { console.error("FAIL", id, e); return; }
  writeFileSync(`dz/frames/${id}.html`, html);
  frames.push({ id, dev, w: (opts as any).w, vh: opts.vh, scroll: opts.scroll, full: opts.full, js: opts.js });
}
export function both(id: string, path: string, main: (dev: "phone" | "desk") => ReactNode, o: { d?: any; p?: any } = {}) {
  app(`${id}-desk`, "desk", path, () => main("desk"), o.d);
  app(`${id}-phone`, "phone", path, () => main("phone"), o.p);
}
export function done() { writeFileSync("dz/frames.json", JSON.stringify(frames)); }
export const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const img = (n: string) => `art/c-${slug(n)}.jpg`;
export const crop = (n: string) => `art/a-${slug(n)}.jpg`;
export const NEW = new Date("2026-12-01T12:00:00Z");
export const fact = (cents: number | null) => ({ cents, foilCents: null, etchedCents: null, asOf: NEW });
let n = 0;
export const card = (name: string, typeLine: string, group: string, role: string, cmc: number, over: any = {}): any => {
  const i = n++;
  return { oracleId: "o-" + slug(name), name, typeLine, cardTypeGroup: group, role, cmc, owned: true, quantity: 1, auto: false,
    price: fact(80 + i * 37), manaCost: null, imageUri: img(name), artCropUri: crop(name), printedName: null, printedSetCode: null, printedCollectorNumber: null, ...over };
};
const HAS = new Set(["ghalta-primal-hunger", "polyraptor", "avenger-of-zendikar"]);
const artOf = (n: string, k: "c" | "a") => HAS.has(slug(n)) ? `art/${k}-${slug(n)}.jpg` : null;
export const CARDS = [
  card("Polyraptor", "Creature — Dinosaur", "Creatures", "other", 8, { manaCost: "{6}{G}{G}" }),
  card("Avenger of Zendikar", "Creature — Elemental", "Creatures", "other", 7, { manaCost: "{5}{G}{G}" }),
  card("Craterhoof Behemoth", "Creature — Beast", "Creatures", "other", 8, { owned: false, price: fact(3890), manaCost: "{5}{G}{G}{G}" }),
  card("Pathbreaker Ibex", "Creature — Goat", "Creatures", "other", 6, { manaCost: "{4}{G}{G}" }),
  card("Worldspine Wurm", "Creature — Wurm", "Creatures", "other", 11, { manaCost: "{8}{G}{G}{G}" }),
  card("Elvish Mystic", "Creature — Elf Druid", "Creatures", "ramp", 1, { manaCost: "{G}" }),
  card("Llanowar Elves", "Creature — Elf Druid", "Creatures", "ramp", 1, { manaCost: "{G}" }),
  card("Garruk's Uprising", "Enchantment", "Enchantments", "draw", 3, { manaCost: "{2}{G}" }),
  card("Elemental Bond", "Enchantment", "Enchantments", "draw", 3, { proxied: true, manaCost: "{2}{G}" }),
  card("Sol Ring", "Artifact", "Artifacts", "ramp", 1, { manaCost: "{1}" }),
  card("Arcane Signet", "Artifact", "Artifacts", "ramp", 2, { manaCost: "{2}" }),
  card("Cultivate", "Sorcery", "Sorceries", "ramp", 3, { manaCost: "{2}{G}" }),
  card("Kodama's Reach", "Sorcery", "Sorceries", "ramp", 3, { manaCost: "{2}{G}" }),
  card("Beast Within", "Instant", "Instants", "removal", 3, { manaCost: "{2}{G}" }),
  card("Return to Nature", "Instant", "Instants", "removal", 2, { manaCost: "{1}{G}" }),
  card("Harmonize", "Sorcery", "Sorceries", "draw", 4, { manaCost: "{2}{G}{G}" }),
  card("Triumph of the Hordes", "Sorcery", "Sorceries", "other", 4, { owned: false, price: fact(620), manaCost: "{2}{G}{G}" }),
  card("Forest", "Basic Land — Forest", "Lands", "land", 0, { quantity: 34, price: fact(5) }),
  card("Rogue's Passage", "Land", "Lands", "land", 0),
  card("Castle Garenbrig", "Land", "Lands", "land", 0),
].map((c: any) => ({ ...c, imageUri: artOf(c.name, "c"), artCropUri: artOf(c.name, "a") }));
export const commander: any = { oracleId: "ghalta", name: "Ghalta, Primal Hunger", colorIdentity: ["G"], manaCost: "{10}{G}{G}", cmc: 12,
  typeLine: "Legendary Creature — Elder Dinosaur", oracleText: null, imageUri: img("Ghalta, Primal Hunger"), artCropUri: crop("Ghalta, Primal Hunger"), owned: true };
const built = CARDS.reduce((s, c) => s + c.quantity, 0);
const toBuy = CARDS.filter((c) => !c.owned).length;
export const DECK: any = { id: "d1", name: "Ghalta Stomps", createdAt: new Date("2026-09-01"), filled: false, commander, partner: null, cards: CARDS,
  unresolvedRows: [], built, ownedCount: built - toBuy, coveredCount: built - toBuy, toBuyCount: toBuy, total: built, declaredBracket: 3,
  intent: null, intentSeeded: false, noteCounts: { gameChanger: 1, extraTurns: 0, tutor: 0 }, limits: { capCents: 1000, sets: [], ownedOnly: false } };
const sug = (name: string, role: string, i: number, over: any = {}): any => ({ facts: null, oracleId: "s-" + slug(name), name, reason: "edhrec", reasonType: "edhrec", reasonLabel: "EDHREC staple",
  owned: i % 3 !== 0, inDeck: false, typeLine: "Artifact", cardTypeGroup: "Artifacts", role, imageUri: null, manaCost: "{2}", manaValue: 2, inclusionPct: 40 - i, lift: null, synergyFigure: null, ...over });
export const SUGS = [
  sug("Mind Stone", "ramp", 0), sug("Fellwar Stone", "ramp", 1), sug("Thought Vessel", "ramp", 2),
  sug("Abrade", "removal", 5, { typeLine: "Instant", cardTypeGroup: "Instants" }), sug("Vandalblast", "removal", 7, { typeLine: "Sorcery", cardTypeGroup: "Sorceries" }), sug("Beast Within", "removal", 8, { typeLine: "Instant", cardTypeGroup: "Instants" }),
  sug("Light Up the Stage", "draw", 9, { typeLine: "Sorcery", cardTypeGroup: "Sorceries" }), sug("Wheel of Fortune", "draw", 10, { typeLine: "Sorcery", cardTypeGroup: "Sorceries" }),
  sug("Anger of the Gods", "wipe", 13, { typeLine: "Sorcery", cardTypeGroup: "Sorceries" }),
];
