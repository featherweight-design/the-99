import { writeFileSync, readFileSync } from "node:fs";
import { shell } from "./shell";
import { home, FEED, view, DECKS } from "./fix";
import { ReleasePage, type ReleaseView } from "../src/components/release/release-page";
import { CardDetailContext } from "../src/components/cards/card-detail-context";
import { StoreProvider } from "../src/components/stores/store-provider";
import { NewsSection } from "../src/components/settings/news-section";
import { FEED_KINDS, isDefaultOn } from "../src/lib/feed/kinds";
import { releaseCopy } from "../src/lib/copy/release";
import { ReleasePreviewBar } from "../src/components/release/release-preview-bar";
import { named } from "../src/lib/person-name/mint";
const G = globalThis as any;
const CARDS: any[] = JSON.parse(readFileSync("/tmp/sr/cards.json", "utf8"));
const by = new Map(CARDS.map((r) => [r[1], r]));
const cell = (slug: string, owned = false): any => { const r = by.get(slug)!; return { scryfallId: "s-" + slug, oracleId: "o-" + slug, collectorNumber: r[2], name: r[0], imageUriSmall: `art/c-${slug}.jpg`, imageUri: `art/c-${slug}.jpg`, colorIdentity: r[3], rarity: r[4], booster: true, isVariant: false, owned, byName: false, foilOnly: false, finishes: owned ? ["nonfoil"] : [] }; };
const hero = (slug: string) => ({ oracleId: "o-" + slug, name: by.get(slug)![0], image: `art/c-${slug}.jpg`, art: `art/a-${slug}.jpg` });
const pc = (slug: string) => ({ oracleId: "o-" + slug, name: by.get(slug)![0], imageUri: `art/c-${slug}.jpg` });
const precon = (fileName: string, name: string, identity: string[], owned: number, commanders: any[]): any => ({ fileName, name, setCode: "NAC", releaseDate: "2027-02-05", twinName: null, commanders, identity, owned, of: 100, unmapped: 0, built: [] });
const PRECONS = [
  precon("TerrorsOfTheAbyss_NAC", "Terrors of the Abyss", ["U", "B", "G"], 31, [pc("xeketh-revenist-faithful"), pc("the-noble-serpent")]),
  precon("BloodInTheWater_NAC", "Blood in the Water", ["U", "R"], 18, []),
  precon("MerfolkRegiment_NAC", "Merfolk Regiment", ["W", "U", "G"], 24, []),
  precon("SealTheDeal_NAC", "Seal the Deal", ["R", "W"], 12, []),
];
const COMMANDERS = ["salinae-the-ocean-mother", "tecton-malignant-ruin", "goramou-the-coral-taken", "xeketh-revenist-faithful", "the-noble-serpent"].map((s) => cell(s));
const USD: Record<string, number> = { "salinae-the-ocean-mother": 4398, "tecton-malignant-ruin": 2635, "goramou-the-coral-taken": 1316, "abyssal-lotus": 7159, "ring-of-unity": 4510, "calmwater-mentor": 6499, "shimmering-citadel": 1240, "the-noble-serpent": 890, "xeketh-revenist-faithful": 1120 };
const AS_OF = "2026-11-23T03:00:00Z";
const PRICES = Object.entries(USD).map(([s, cents]) => ({ scryfallId: "s-" + s, cents, foilCents: null, etchedCents: null, asOf: new Date(AS_OF) }));
const base = (fit: "colours" | "edhrec"): ReleaseView => ({
  code: "nau", name: "Nauctis: The Sunken Realm", iconSvgUri: null, fit,
  stage: fit === "colours" ? releaseCopy.stage.out : releaseCopy.stage.outSince(14),
  line: releaseCopy.heroLine(271, fit === "colours" ? 4 : 3), date: releaseCopy.heroDate("Feb 5, 2027"), edhrecOn: "Feb 19",
  hero: [hero("salinae-the-ocean-mother"), hero("abyssal-lotus"), hero("tecton-malignant-ruin")],
  decks: fit === "colours" ? [
    { id: "d1", name: "Ashen Banner Parade", commander: "Ashling", cells: ["abyssal-lotus", "salinae-the-ocean-mother", "tecton-malignant-ruin", "ring-of-unity", "calmwater-mentor"].map((s) => cell(s)), more: 213 },
    { id: "d4", name: "Crystal Tower", commander: "Y'shtola", cells: ["abyssal-lotus", "salinae-the-ocean-mother", "tecton-malignant-ruin", "ring-of-unity", "shimmering-citadel"].map((s) => cell(s)), more: 95 },
    { id: "d3", name: "Counting Lands", commander: "Zimone", cells: ["abyssal-lotus", "salinae-the-ocean-mother", "ring-of-unity"].map((s) => cell(s)), more: 41 },
    { id: "d2", name: "Giada's Choir", commander: "Giada", cells: ["abyssal-lotus", "calmwater-mentor", "ring-of-unity"].map((s) => cell(s)), more: 38 },
  ] : [
    { id: "d1", name: "Ashen Banner Parade", commander: "Ashling", cells: ["abyssal-lotus", "ring-of-unity", "goramou-the-coral-taken", "salinae-the-ocean-mother"].map((s) => cell(s)), more: 0 },
    { id: "d4", name: "Crystal Tower", commander: "Y'shtola", cells: ["shimmering-citadel", "tecton-malignant-ruin", "abyssal-lotus"].map((s) => cell(s)), more: 0 },
    { id: "d2", name: "Giada's Choir", commander: "Giada", cells: ["calmwater-mentor", "ring-of-unity"].map((s) => cell(s)), more: 0 },
  ],
  commanders: COMMANDERS, precons: PRECONS, prices: PRECONS ? (PRICES as any) : [], newestAsOf: AS_OF,
  story: fit === "colours"
    ? { url: "https://magic.wizards.com/en/story", pieces: [], next: "Mon Feb 15" }
    : { url: "https://magic.wizards.com/en/story", pieces: [{ n: 1, of: 5, href: "/lore/into-nauctis-1", title: "Who rules the deep" }], next: "Mon Feb 22" },
  yourSet: fit === "colours" ? { owned: 0, of: 271 } : { owned: 14, of: 271 },
  friends: fit === "colours" ? [] : [
    { publicId: "p1", name: named("Colin"), art: "art/face-ghalta.jpg", spares: 3 },
    { publicId: "p2", name: named("Peter"), art: "art/face-jace.jpg", spares: 1 },
  ],
});
const page = (v: ReleaseView, reveal: any = "rest", preview: any = undefined) => (
  <CardDetailContext.Provider value={{ open() {}, setSiblings() {}, close() {}, openOracleId: null } as any}>
    <StoreProvider store="manapool" canChange><ReleasePage view={v} reveal={reveal} preview={preview} /></StoreProvider>
  </CardDetailContext.Provider>
);
const releaseItem = view(0, { kind: "release", key: "rel-nau", unseen: true, name: "Nauctis: The Sunken Realm", href: "/release/nau", at: new Date("2026-11-23T09:00:00Z").toISOString(),
  release: { name: "Nauctis: The Sunken Realm", decks: 4, href: "/release/nau", cards: ["salinae-the-ocean-mother", "abyssal-lotus", "tecton-malignant-ruin"].map((s) => ({ oracleId: "o-" + s, name: by.get(s)![0], image: `art/c-${s}.jpg`, art: `art/a-${s}.jpg`, colorIdentity: by.get(s)![3] })) } });
const kinds = FEED_KINDS.map((k) => ({ kind: k, on: k === "release" || isDefaultOn(k) || ["price-drop", "trade-match", "combo"].includes(k) }));
for (const vw of [390, 1300]) {
  G.__VW = vw; G.__FOOT = false; G.__FACE = { name: "You", art: "art/a-tam.jpg", commander: null }; G.__BADGES = {};
  writeFileSync(`dz/frames/rel-day0-${vw}.html`, shell(page(base("colours")), "/release/nau"));
  writeFileSync(`dz/frames/rel-preview-${vw}.html`, shell(page(base("colours"), "rest", <ReleasePreviewBar stage="day0" asOf="Thu Feb 5, 2027" />), "/release/nau/preview"));
  writeFileSync(`dz/frames/rel-day14-${vw}.html`, shell(page(base("edhrec")), "/release/nau"));
  for (const r of ["pile", "deal", "rest"]) writeFileSync(`dz/frames/rel-reveal-${r}-${vw}.html`, shell(page(base("colours"), r), "/release/nau"));
  writeFileSync(`dz/frames/rel-settings-${vw}.html`, shell(<div className="mx-auto w-full max-w-[760px] px-[16px] py-[24px]"><NewsSection kinds={kinds as any} push={{ publicKey: "k", on: ["release", "spare-request", "trade"] } as any} /></div>, "/settings"));
  G.__TRACKER = false;
  writeFileSync(`dz/frames/rel-home-${vw}.html`, home({ vw, busy: false, feed: { ...FEED, lead: releaseItem, unseen: 1, items: FEED.items.map((i: any) => ({ ...i, unseen: false })) } }));
}
console.log("ok", DECKS.length);
