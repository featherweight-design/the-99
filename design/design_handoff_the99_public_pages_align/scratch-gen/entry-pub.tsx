import * as React from "react";
import { createRoot } from "react-dom/client";
import { PublicDeckPage } from "@/components/public/deck-page";
import { PublicCardPage } from "@/components/public/card-page";
import { PublicCommanderPage } from "@/components/public/commander-page";
import { deckAt } from "./fx/fxz";
// @ts-ignore
import ART from "./fx/art.txt";
// @ts-ignore
import SF from "./fx/sf.json";

const FIX: any = (window as any).FIX;
const G = globalThis as any;
G.__WIDE = (FIX.w ?? 390) >= 768; G.__PATH = "/d/k7Qx2mPa9vRt";
const have = new Set(String(ART).trim().split("\n"));
const artOk = (u: string | null) => (u && have.has(u.split("/").pop()!.replace(/\.jpg$/, "")) ? u : null);
if (FIX.ls) for (const [k, v] of Object.entries(FIX.ls)) localStorage.setItem(k, v as string);
const slugOf = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const img = (n: string) => `http://app.local/art/c-${slugOf(n)}.jpg`;
const crop = (n: string) => `http://app.local/art/a-${slugOf(n)}.jpg`;
const sf = (n: string) => (SF as any)[n];
const pslug = (n: string) => `${slugOf(n)}-0a1b2c3d4e5f`;

function deck() {
  const d = deckAt(99);
  let cards = d.cards.map((c: any) => ({ ...c, imageUri: artOk(c.imageUri), artCropUri: null, slug: c.oracleId }));
  return {
    name: "Zimone's Prime Time",
    commanders: [{ ...d.commander, name: "Zimone, Infinite Analyst", imageUri: img("Zimone, Infinite Analyst"), slug: pslug("Zimone, Infinite Analyst"), quantity: 1, printing: "SOC · 10", foil: null }],
    cards, colorIdentity: ["G", "U"], built: 99, commanderPage: true,
  };
}

const NOBR = { massLandDenial: false, massLandDenialSources: [], extraTurn: false, extraTurnSources: [], tutor: false };
function card(out: boolean) {
  const s = sf(out ? "Gargantos, the Endbringer" : "Zimone, Infinite Analyst");
  return {
    oracleId: s.oracle_id, name: s.name, slug: pslug(s.name), manaCost: s.mana_cost, cmc: 3, colorIdentity: s.color_identity,
    typeLine: s.type_line, oracleText: s.oracle_text, keywords: out ? ["Deathtouch"] : [], commanderLegal: !out, outOn: out ? "2027-04-09" : null,
    rarity: s.rarity, gameChanger: false, imageUri: img(s.name), scryfallId: s.id, artCropUri: crop(s.name),
    flavorText: s.flavor_text ?? null, artist: s.artist, backImageUri: null, layout: "normal",
    faces: [{ name: s.name, typeLine: s.type_line }], bracket: NOBR,
    printings: out
      ? [{ scryfallId: s.id, setCode: "mdc", collectorNumber: "399", imageUriSmall: img(s.name) }]
      : [{ scryfallId: s.id, setCode: "soc", collectorNumber: "10", imageUriSmall: img(s.name) }, { scryfallId: "x2", setCode: "soc", collectorNumber: "288", imageUriSmall: null }, { scryfallId: "x3", setCode: "soc", collectorNumber: "322", imageUriSmall: null }, { scryfallId: "x4", setCode: "psoc", collectorNumber: "10p", imageUriSmall: null }],
    printingsCapped: false, commanderSlug: out ? null : pslug(s.name),
  };
}
const STORY = { lore: { title: "Zimone and the prime lands", href: "/lore/zimone-prime", when: "Apr 5" }, wizards: { title: "The Legends of Secrets of Strixhaven", href: "https://magic.wizards.com/en/news/magic-story" } };

const link = (n: string) => ({ oracleId: "o-" + slugOf(n), name: n, slug: pslug(n), imageUri: img(n) });
function commander(out: boolean) {
  const s = sf(out ? "Gargantos, the Endbringer" : "Zimone, Infinite Analyst");
  const base = {
    oracleId: s.oracle_id, name: s.name, slug: pslug(s.name), manaCost: s.mana_cost, colorIdentity: s.color_identity, typeLine: s.type_line,
    oracleText: s.oracle_text, commanderLegal: !out, imageUri: img(s.name), artCropUri: crop(s.name), backImageUri: null, layout: "normal",
    budgetCounts: {}, engine: null, outOn: out ? "2027-04-09" : null, printing: out ? "MDC · 399" : "SOC · 10",
  };
  if (out) return { ...base, state: "absent", rank: null, deckCount: null, tags: [], bracketCounts: {}, prose: null, similar: [], signature: [] };
  return {
    ...base, state: "ok", rank: 214, deckCount: 6412,
    tags: [["X spells", 2210], ["+1/+1 counters", 1980], ["Ramp", 1544], ["Big mana", 1120], ["Hydras", 870], ["Spellslinger", 610], ["Card draw", 540], ["Fractals", 402]].map(([label, count], i) => ({ slug: "t" + i, label, count })),
    bracketCounts: { "1": 22, "2": 1310, "3": 1602, "4": 188, "5": 14 },
    prose: "Zimone grows with every X spell you cast and makes the next one cheaper, so a Simic ramp deck turns into a pile of huge, cheap X spells.",
    signature: [["Hydroid Krasis", 61], ["Finale of Devastation", 54], ["Genesis Wave", 47], ["Pull from Tomorrow", 44], ["Stroke of Genius", 39], ["Biomass Mutation", 33]].map(([n, p]) => ({ ...link(n as string), inclusion: p as number, synergy: 0.4 })),
    similar: ["Tatyova, Benthic Druid", "Aesi, Tyrant of Gyre Strait", "Kodama of the West Tree", "Ezuri, Claw of Progress", "Rootha, Mercurial Artist", "Kinnan, Bonder Prodigy"].map(link),
  };
}

const scene = FIX.scene ?? "deck";
const el = scene === "deck" ? <PublicDeckPage deck={deck() as any} links />
  : scene === "card" ? <PublicCardPage card={card(false) as any} commanderLinks story={STORY as any} />
  : scene === "cardOut" ? <PublicCardPage card={card(true) as any} commanderLinks story={null} />
  : scene === "cmd" ? <PublicCommanderPage commander={commander(false) as any} {...({ story: STORY } as any)} />
  : <PublicCommanderPage commander={commander(true) as any} />;
createRoot(document.getElementById("root")!).render(el);
