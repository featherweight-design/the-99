// MODE=base|prop npx tsx dz/r-boost.tsx  -> dz/frames/{base|prop}-*.html
import { writeFileSync, readFileSync } from "node:fs";
import { shell } from "./shell";
import { home, FEED, view } from "./fix";
import { ReleasePage } from "../src/components/release/release-page";
import { CardDetailContext } from "../src/components/cards/card-detail-context";
import { StoreProvider } from "../src/components/stores/store-provider";
import { NewsSection } from "../src/components/settings/news-section";
import { FEED_KINDS, isDefaultOn } from "../src/lib/feed/kinds";
import { releaseCopy } from "../src/lib/copy/release";
import { named } from "../src/lib/person-name/mint";
import { arcById } from "../src/lib/lore/arcs";
import { arcView } from "../src/lib/lore/view";
const MODE = process.env.MODE ?? "prop";
const PROP = MODE === "prop";
const G = globalThis as any;
const CARDS: any[] = JSON.parse(readFileSync("/tmp/sr/cards.json", "utf8"));
const by = new Map(CARDS.map((r) => [r[1], r]));
const cell = (slug: string, owned = false): any => { const r = by.get(slug)!; return { scryfallId: "s-" + slug, oracleId: "o-" + slug, collectorNumber: r[2], name: r[0], imageUriSmall: `art/c-${slug}.jpg`, imageUri: `art/c-${slug}.jpg`, colorIdentity: r[3], rarity: r[4], booster: true, isVariant: false, owned, byName: false, foilOnly: false, finishes: owned ? ["nonfoil"] : [] }; };
const hero = (slug: string) => ({ oracleId: "o-" + slug, name: by.get(slug)![0], image: `art/c-${slug}.jpg`, art: `art/a-${slug}.jpg` });
const pc = (slug: string) => ({ oracleId: "o-" + slug, name: by.get(slug)![0], imageUri: `art/c-${slug}.jpg` });
const precon = (fileName: string, name: string, identity: string[], owned: number, commanders: any[]): any => ({ fileName, name, setCode: "NAC", releaseDate: "2027-02-05", twinName: null, commanders, identity, owned, of: 100, unmapped: 0, built: [] });
const PRECONS = [
  precon("TerrorsOfTheAbyss_NAC", "Terrors of the Abyss", ["U", "B", "G"], 31, [pc("xeketh-revenist-faithful"), pc("the-noble-serpent")]),
  precon("BloodInTheWater_NAC", "Blood in the Water", ["U", "R"], 18, [pc("goramou-the-coral-taken")]),
  precon("MerfolkRegiment_NAC", "Merfolk Regiment", ["W", "U", "G"], 24, [pc("salinae-the-ocean-mother")]),
  precon("SealTheDeal_NAC", "Seal the Deal", ["R", "W"], 12, [pc("tecton-malignant-ruin")]),
];
const COMMANDERS = ["salinae-the-ocean-mother", "tecton-malignant-ruin", "goramou-the-coral-taken", "xeketh-revenist-faithful", "the-noble-serpent"].map((s) => cell(s));
const USD: Record<string, number> = { "salinae-the-ocean-mother": 4398, "tecton-malignant-ruin": 2635, "goramou-the-coral-taken": 1316, "abyssal-lotus": 7159, "ring-of-unity": 4510, "calmwater-mentor": 6499, "shimmering-citadel": 1240, "the-noble-serpent": 890, "xeketh-revenist-faithful": 1120 };
const AS_OF = "2026-11-23T03:00:00Z";
const PRICES = Object.entries(USD).map(([s, cents]) => ({ scryfallId: "s-" + s, cents, foilCents: null, etchedCents: null, asOf: new Date(AS_OF) }));
const ARC = arcById("into-nauctis")!;
const PLANE_ART = "art/a-shimmering-citadel.jpg";
const W1 = { slug: "into-nauctis-the-ocean-mother", card: "Salinae, the Ocean Mother", art: "art/a-salinae-the-ocean-mother.jpg" };
const story = (fit: "colours" | "edhrec", push: boolean | null): any => {
  if (!PROP) return fit === "colours"
    ? { url: "https://magic.wizards.com/en/story", pieces: [], next: null }
    : { url: "https://magic.wizards.com/en/story", pieces: [{ n: 1, of: 5, href: "/lore/" + W1.slug, title: "The plane", arc: "Into Nauctis" }], next: "Feb 22" };
  if (fit === "colours") return { url: "https://magic.wizards.com/en/story", plane: "Nauctis", arc: arcView(ARC, new Map()), push, next: "Monday, Feb 15",
    lead: { kind: "soon", startsOn: "Monday, Feb 15", art: PLANE_ART } };
  return { url: "https://magic.wizards.com/en/story", plane: "Nauctis", arc: arcView(ARC, new Map([[1, W1]])), push, next: "Monday, Feb 22",
    lead: { kind: "piece", slug: W1.slug, week: 1, thisWeek: true, title: "The Ocean Mother", art: W1.art,
      hook: "Before Nauctis sank, a whale god sang its tides. Wizards’ story opens with what she still remembers.",
      byline: "By Colin Griffith · Art by Alexander Ostrowski · Monday, February 15 · 4 min read" } };
};
const base = (fit: "colours" | "edhrec", push: boolean | null = true): any => ({
  code: "nau", name: "Nauctis: The Sunken Realm", decksName: "Nauctis", theme: "nauctis", iconSvgUri: null, fit,
  stage: fit === "colours" ? releaseCopy.stage.outToday : releaseCopy.stage.outSince(14),
  line: releaseCopy.heroLine(271, fit === "colours" ? 4 : 3), date: releaseCopy.heroDate("Feb 5, 2027"), edhrecOn: "Feb 19",
  hero: [hero("salinae-the-ocean-mother"), hero("abyssal-lotus"), hero("tecton-malignant-ruin")],
  decks: fit === "colours" ? [
    { id: "d1", name: "Ashen Banner Parade", commander: "Ashling", cells: ["abyssal-lotus", "salinae-the-ocean-mother", "tecton-malignant-ruin", "ring-of-unity", "calmwater-mentor", "shimmering-citadel"].map((s) => cell(s)), more: 213, morePhone: 216 },
    { id: "d4", name: "Crystal Tower", commander: "Y'shtola", cells: ["abyssal-lotus", "salinae-the-ocean-mother", "tecton-malignant-ruin", "ring-of-unity", "shimmering-citadel"].map((s) => cell(s)), more: 0, morePhone: 2 },
  ] : [
    { id: "d1", name: "Ashen Banner Parade", commander: "Ashling", cells: ["abyssal-lotus", "ring-of-unity", "goramou-the-coral-taken", "salinae-the-ocean-mother"].map((s) => cell(s)), more: 0, morePhone: 1 },
    { id: "d4", name: "Crystal Tower", commander: "Y'shtola", cells: ["shimmering-citadel", "tecton-malignant-ruin", "abyssal-lotus"].map((s) => cell(s)), more: 0, morePhone: 0 },
  ],
  commanders: COMMANDERS, precons: PRECONS, prices: PRICES as any, newestAsOf: AS_OF, oracleIds: [],
  story: story(fit, push),
  yourSet: fit === "colours" ? { owned: 0, of: 271 } : { owned: 14, of: 271 },
});
const FRIENDS = [
  { publicId: "p1", name: named("Colin"), art: "art/face-ghalta.jpg", spares: 3 },
  { publicId: "p2", name: named("Peter"), art: "art/face-jace.jpg", spares: 1 },
];
const page = (v: any, friends: any[] = []) => (
  <CardDetailContext.Provider value={{ open() {}, setSiblings() {}, close() {}, openOracleId: null } as any}>
    <StoreProvider store="manapool"><ReleasePage view={v} friends={friends} /></StoreProvider>
  </CardDetailContext.Provider>
);
const releaseItem = view(0, { kind: "release", key: "release:nau", unseen: true, name: "Nauctis: The Sunken Realm", href: "/release/nau", at: new Date("2026-11-23T09:00:00Z").toISOString(),
  card: { ...hero("abyssal-lotus") },
  release: { code: "nau", name: "Nauctis: The Sunken Realm", decks: 4, fitDecks: 4, cards: ["salinae-the-ocean-mother", "abyssal-lotus", "tecton-malignant-ruin"].map((s) => ({ oracleId: "o-" + s, name: by.get(s)![0], image: `art/c-${s}.jpg`, art: `art/a-${s}.jpg`, colorIdentity: by.get(s)![3] })),
    ...(PROP ? { story: { arc: "Into Nauctis", weeks: 5, startsOn: "Mon Feb 15", art: PLANE_ART } } : {}) } });
const kinds = FEED_KINDS.map((k) => ({ kind: k, on: isDefaultOn(k) || ["price-drop", "trade-match", "combo"].includes(k) }));
const pushOn = FEED_KINDS.filter((k) => isDefaultOn(k));
for (const vw of [390, 1300]) {
  G.__VW = vw; G.__FOOT = false; G.__FACE = { name: "You", art: "art/a-tam.jpg", commander: null }; G.__BADGES = {}; G.__TRACKER = false;
  writeFileSync(`dz/frames/${MODE}-day0-${vw}.html`, shell(page(base("colours", true)), "/release/nau"));
  writeFileSync(`dz/frames/${MODE}-day14-${vw}.html`, shell(page(base("edhrec", true), FRIENDS), "/release/nau"));
  if (PROP) writeFileSync(`dz/frames/${MODE}-day0off-${vw}.html`, shell(page(base("colours", false)), "/release/nau"));
  writeFileSync(`dz/frames/${MODE}-settings-${vw}.html`, shell(<div className="mx-auto w-full max-w-[760px] px-[16px] py-[24px]"><NewsSection kinds={kinds as any} push={{ publicKey: "k", on: pushOn } as any} /></div>, "/settings"));
  writeFileSync(`dz/frames/${MODE}-home-${vw}.html`, home({ vw, busy: false, feed: { ...FEED, lead: releaseItem, unseen: 1, items: FEED.items.map((i: any) => ({ ...i, unseen: false })) } }));
}
console.log("ok", MODE);
