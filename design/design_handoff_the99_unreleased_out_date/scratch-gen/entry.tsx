import * as React from "react";
import { createRoot } from "react-dom/client";
import { OpenPreconView } from "@/components/decks/precons/open-precon-view";
import { assembleEarlyList } from "@/lib/announcements/early-list-read";
import { PublicCardPage } from "@/components/public/card-page";
import { preconsCopy, preconAddedDay } from "@/lib/copy/precons";

if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
const FIX: any = (window as any).FIX;
const art = (k: string) => `http://app.local/art/${k}.jpg`;
const GARG = "759e7e44-a082-419f-abd3-aabc45c47334";
const ORACLE = "Deathtouch\nGargantos enters with three +1/+1 counters on him.\nAt the beginning of your upkeep, double the number of +1/+1 counters on Gargantos.\nWhenever Gargantos deals combat damage to an opponent, he deals that much damage to each other opponent.";
const F = (oracleId: string, name: string, typeLine: string, manaCost: string | null, ci: string[], img: string, legal = true, unreleased = false) =>
  [oracleId, { oracleId, name, typeLine, manaCost, layout: "normal", colorIdentity: ci, imageUri: art(img), legal, unreleased }] as const;
const facts = new Map<string, any>([
  F(GARG, "Gargantos, the Endbringer", "Legendary Creature — Elder God Horror", "{2}{B}{G}", ["B", "G"], "garg", false, true),
  F("sol", "Sol Ring", "Artifact", "{1}", [], "sol-ring"),
  F("signet", "Arcane Signet", "Artifact", "{2}", [], "arcane-signet"),
  F("golgari", "Golgari Signet", "Artifact", "{2}", [], "golgari-signet"),
  F("tower", "Command Tower", "Land", null, [], "command-tower"),
  F("swamp", "Swamp", "Basic Land — Swamp", null, [], "swamp"),
  F("forest", "Forest", "Basic Land — Forest", null, [], "forest"),
]);
const page = assembleEarlyList({
  contentfulId: "post1", position: 0,
  list: {
    postTitle: "Marvel's Darkhold Destiny Commander decklists", url: "https://magic.wizards.com/en/news/announcements/x", publishedAt: "2026-12-16T16:00:00.000Z",
    title: "Elder God Rising", commanderCardId: GARG, commanderName: "Gargantos, the Endbringer", partnerCardId: null, partnerName: null, partnerRole: null,
    cards: [
      { name: "Gargantos, the Endbringer", count: 1, cardId: GARG }, { name: "Sol Ring", count: 1, cardId: "sol" }, { name: "Arcane Signet", count: 1, cardId: "signet" },
      { name: "Golgari Signet", count: 1, cardId: "golgari" }, { name: "Command Tower", count: 1, cardId: "tower" }, { name: "Swamp", count: 14, cardId: "swamp" }, { name: "Forest", count: 14, cardId: "forest" },
      { name: "Chthon, the Elder God", count: 1, cardId: null },
    ],
  },
  facts, owned: new Set(["sol", "signet", "tower", "swamp", "forest"]), hasCollection: true,
  set: { code: "mdc", name: "Marvel's Darkhold Destiny Commander", releaseDate: "2027-04-09" }, today: "2026-12-19",
});

const detail = (id: string) => {
  const f = facts.get(id)!;
  const garg = id === GARG;
  return {
    oracleId: id, name: f.name, typeLine: f.typeLine, manaCost: f.manaCost, rarity: garg ? "rare" : "uncommon", colorIdentity: f.colorIdentity, imageUri: f.imageUri,
    printedName: null, quantity: 0, setCounts: [], primarySetCode: garg ? "MDC" : "C21",
    oracleText: garg ? ORACLE : null, keywords: garg ? ["Deathtouch"] : [], cmc: 4, layout: "normal", backImageUri: null,
    availability: null, commanderLegal: !garg, hasDecks: true, fitsRead: true, prices: null,
    ...(garg && FIX.tree === "prop" ? { unreleased: true, outOn: "2027-04-09" } : garg ? { unreleased: true } : {}),
    printings: [{ scryfallId: garg ? "60b48730-3590-4c8c-b0e8-6007bb36d6b6" : "p-" + id, setCode: garg ? "MDC" : "C21", setName: garg ? "Marvel's Darkhold Destiny Commander" : "Commander 2021", collectorNumber: garg ? "399" : "1", releasedAt: garg ? "2027-04-09" : "2021-04-23", quantity: 0, finishes: {}, imageUri: f.imageUri, hasOwnArt: true, printedName: null }], setCodes: [garg ? "MDC" : "C21"], preferredPrinting: null,
  };
};
const realFetch = window.fetch.bind(window);
window.fetch = (async (u: any, o?: any) => {
  const url = String(u);
  if (url.includes("/api/card-detail")) {
    const id = new URL(url, "http://app.local").searchParams.get("id")!;
    return new Response(JSON.stringify(detail(id)), { status: 200, headers: { "content-type": "application/json" } });
  }
  return realFetch(u, o);
}) as any;
(globalThis as any).__act = { getCardDetail: async (id: string) => detail(typeof id === "string" ? id : (id as any).oracleId) };

function Early() {
  return (
    <OpenPreconView
      precon={page.precon as any}
      fromNew={false}
      early={{ lead: preconsCopy.early.lead(preconAddedDay(page.postedAt)), tail: preconsCopy.early.tail, postUrl: page.postUrl, unmatched: page.unmatched, unknownCommanders: [] } as any}
    />
  );
}

function Public() {
  const card: any = {
    oracleId: GARG, name: "Gargantos, the Endbringer", slug: "gargantos-the-endbringer", manaCost: "{2}{B}{G}", cmc: 4, colorIdentity: ["B", "G"],
    typeLine: "Legendary Creature — Elder God Horror", oracleText: ORACLE, keywords: ["Deathtouch"], commanderLegal: false,
    outOn: FIX.tree === "prop" ? "2027-04-09" : null, rarity: "rare", gameChanger: false, imageUri: art("garg"), scryfallId: "60b48730-3590-4c8c-b0e8-6007bb36d6b6",
    artCropUri: art("garg-crop"), flavorText: null, artist: "Javier Charro", backImageUri: null, layout: "normal",
    faces: [{ name: "Gargantos, the Endbringer", typeLine: "Legendary Creature — Elder God Horror" }],
    bracket: { massLandDenial: false, massLandDenialSources: [], extraTurn: false, extraTurnSources: [], tutor: false },
    printings: [{ scryfallId: "60b48730-3590-4c8c-b0e8-6007bb36d6b6", setCode: "mdc", collectorNumber: "399", imageUriSmall: art("garg") }],
    printingsCapped: false, commanderSlug: null,
  };
  return <PublicCardPage card={card} commanderLinks={false} />;
}

createRoot(document.getElementById("root")!).render(FIX.scene === "public" ? <Public /> : <Early />);
