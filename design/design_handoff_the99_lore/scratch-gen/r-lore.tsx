import { writeFileSync } from "node:fs";
import { shell, W } from "./shell";
import { renderToString } from "react-dom/server";
import { home, FEED, card, view } from "./fix";
import { LorePieceView } from "../src/components/lore/lore-piece";
import { LoreIndexView } from "../src/components/lore/lore-index";
import { SettingsView } from "../src/components/settings/settings-view";
import { NewsSection } from "../src/components/settings/news-section";
import { PublicCardPage } from "../src/components/public/card-page";
import { FEED_KINDS, isDefaultOn } from "../src/lib/feed/kinds";
import { ROOTHA } from "../src/lib/lore/sample";
const G = globalThis as any;
const out = (n: string, h: string) => writeFileSync(`dz/frames/${n}.html`, h);
const LORE = view(0, { kind: "lore", unseen: true, key: "lore-1", name: null, href: "/lore/rootha-mastering-the-moment",
  card: card("ro", "Rootha, Mastering the Moment", "rootha", ["U", "R"]), lore: { title: ROOTHA.title, hook: ROOTHA.hook + " Week 1 of 5." } });
const quiet = { ...FEED, lead: LORE, unseen: 1, items: FEED.items.map((i: any) => ({ ...i, unseen: false })) };
const busy = { ...FEED, items: [{ ...LORE, key: "lore-row", at: FEED.items[0].at }, ...FEED.items] };
const KINDS = FEED_KINDS.filter((k) => !["spare-share", "trade"].includes(k)).map((kind) => ({ kind, on: isDefaultOn(kind) || ["price-drop", "trade-match", "combo", "new-set"].includes(kind) }));
for (const vw of [390, 1300]) {
  G.__TRACKER = false;
  out(`home-lead-${vw}`, home({ vw, busy: false, feed: quiet }));
  out(`home-row-${vw}`, home({ vw, busy: true, table: false, feed: busy }));
  G.__VW = vw; G.__FOOT = true;
  out(`piece-${vw}`, shell(<LorePieceView piece={ROOTHA} />, "/lore/rootha-mastering-the-moment"));
  out(`index-${vw}`, shell(<LoreIndexView piece={ROOTHA} />, "/lore"));
  out(`settings-${vw}`, shell(<SettingsView><NewsSection kinds={KINDS as any} push={{ publicKey: "k", on: ["spare-request", "trade-match", "lore"] as any }} /></SettingsView>, "/settings"));
  const pc: any = { oracleId: "ro", name: "Rootha, Mastering the Moment", slug: "rootha-mastering-the-moment", manaCost: "{2}{U}{R}", cmc: 4, colorIdentity: ["U", "R"], typeLine: "Legendary Creature — Orc Sorcerer",
    oracleText: "At the beginning of combat on your turn, if you've cast an instant or sorcery spell this turn, create an X/X blue and red Elemental creature token with flying and haste, where X is the greatest mana value among instant and sorcery spells you've cast this turn.",
    keywords: [], commanderLegal: true, rarity: "mythic", gameChanger: false, imageUri: "art/c-rootha.jpg", scryfallId: "s1", artCropUri: "art/crop-rootha.jpg", backImageUri: null, layout: "normal",
    faces: [{ name: "Rootha, Mastering the Moment", typeLine: "Legendary Creature — Orc Sorcerer" }], bracket: { tutor: false, massLandDenial: false, extraTurns: false, twoCardCombo: false } as any,
    printings: [{ scryfallId: "s1", setCode: "soc", collectorNumber: "8", imageUriSmall: "art/c-rootha.jpg" }], printingsCapped: false, commanderSlug: "rootha-mastering-the-moment",
    flavorText: "“" + ROOTHA.card.flavor + "”", artist: ROOTHA.card.artist,
    story: { lore: { title: ROOTHA.title, href: "/lore/rootha-mastering-the-moment", when: "Dec 14" }, wizards: { title: "The Legends of Secrets of Strixhaven", href: ROOTHA.sources[0].url } } };
  const base = { ...pc, flavorText: null, artist: null, story: null };
  out(`card-${vw}`, renderToString(W(<PublicCardPage card={pc} commanderLinks />, "/card/rootha")));
  out(`card-base-${vw}`, renderToString(W(<PublicCardPage card={base} commanderLinks />, "/card/rootha")));
  G.__VW = 0; G.__FOOT = false;
}
console.log("ok");
