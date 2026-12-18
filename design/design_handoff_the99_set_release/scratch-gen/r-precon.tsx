import { writeFileSync, readFileSync } from "node:fs";
import { shell } from "./shell";
import { OpenPreconView } from "../src/components/decks/precons/open-precon-view";
import { CardDetailContext } from "../src/components/cards/card-detail-context";
import { StoreProvider } from "../src/components/stores/store-provider";
const G = globalThis as any;
const CARDS: any[] = JSON.parse(readFileSync("/tmp/sr/cards.json", "utf8"));
const by = new Map(CARDS.map((r) => [r[1], r]));
const card = (slug: string, cmd = false, owned = false): any => { const r = by.get(slug)!; return { oracleId: "o-" + slug, name: r[0], typeLine: cmd ? "Legendary Creature" : "Artifact", manaCost: null, layout: "normal", imageUri: `art/c-${slug}.jpg`, artCropUri: `art/a-${slug}.jpg`, quantity: 1, foil: 0, isCommander: cmd, basic: false, owned, legal: true, printing: null }; };
const pc = (slug: string) => ({ oracleId: "o-" + slug, name: by.get(slug)![0], imageUri: `art/c-${slug}.jpg`, colorIdentity: by.get(slug)![3] });
const row: any = { fileName: "TerrorsOfTheAbyss_NAC", name: "Terrors of the Abyss", setCode: "NAC", releaseDate: "2027-02-05", twinName: null, commanders: [pc("xeketh-revenist-faithful"), pc("the-noble-serpent")], identity: ["U", "B", "G"], owned: 31, of: 100, unmapped: 0, built: [] };
const precon: any = { kind: "precon", row, setName: "Nauctis Commander", hasCollection: true, decks: [], addedOn: null, collector: null,
  cards: [card("xeketh-revenist-faithful", true), card("the-noble-serpent", true), card("ring-of-unity", false, true), card("crucible-of-worlds", false, true), card("shimmering-citadel")] };
for (const vw of [390, 1300]) {
  G.__VW = vw; G.__FOOT = false; G.__FACE = { name: "You", art: "art/a-tam.jpg", commander: null }; G.__BADGES = {};
  writeFileSync(`dz/frames/precon-buy-${vw}.html`, shell(
    <CardDetailContext.Provider value={{ open() {}, setSiblings() {}, close() {}, openOracleId: null } as any}>
      <StoreProvider store="manapool" canChange><OpenPreconView precon={precon} fromNew={false} /></StoreProvider>
    </CardDetailContext.Provider>, "/decks/precons/TerrorsOfTheAbyss_NAC"));
}
console.log("ok");
