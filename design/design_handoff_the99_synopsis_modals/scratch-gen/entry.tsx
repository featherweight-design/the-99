import * as React from "react";
import { createRoot } from "react-dom/client";
import { SynopsisModal, VersionSynopsisModal, PreconSynopsisModal } from "@/components/decks/synopsis-body";
import { HoverPreviewProvider } from "@/components/decks/hover-preview";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";

const FIX: any = (window as any).FIX;
const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ok = (s: string) => ({ section: s, status: "ok", failed: 0, total: 2 });
const VERD = ["overview", "primer", "keyCards", "weaknesses"].map(ok) as any;
const IMG: Record<string, string> = {
  "Ghalta, Primal Hunger": "/art/c-ghalta.jpg", "Polyraptor": "/art/c-polyraptor.jpg", "Avenger of Zendikar": "/art/c-avenger-of-zendikar.jpg",
  "Swords to Plowshares": "/art/c-swords.jpg", "Path to Exile": "/art/c-path.jpg", "Wizard's Staff": "/art/c-wizards-staff.jpg", "Moonmist": "/art/c-moonmist.jpg",
  "The Wise Mothman": "/art/c-mothman.jpg", "Counterspell": "/art/c-counterspell.jpg", "Heartless Act": "/art/c-heartless-act.jpg",
  "Cemetery Prowler": "/art/c-cemetery-prowler.jpg", "All Is Dust": "/art/c-all-is-dust.jpg", "Flickering Hound": "/art/c-flickering-hound.jpg",
};
const cardsOf = (names: string[]) => Object.fromEntries(names.map((n) => [n.toLowerCase(), { oracleId: "o-" + slug(n), name: n }]));
const artOf = (names: string[]) => new Map(names.map((n) => ["o-" + slug(n), { name: n, imageUri: IMG[n] ?? null }]));

const GH = ["Ghalta, Primal Hunger", "Polyraptor", "Avenger of Zendikar", "Swords to Plowshares", "Path to Exile", "Moonmist", "Wizard's Staff"];
const ghalta: any = {
  verdicts: VERD,
  overview: "Cheap fatties make [[Ghalta, Primal Hunger]] cost two, and trample turns every big body into damage. [[Avenger of Zendikar]] and [[Polyraptor]] go wide when the table blocks.",
  primer: {
    strategy: ["Ramp into a five-drop by turn three.", "Cast [[Ghalta, Primal Hunger]] for two and swing.", "[[Avenger of Zendikar]] widens the board for the last swing."],
    mulligan: { keep: ["Three lands and a ramp spell."], sendBack: ["No green source."] },
    tips: [{ cards: ["Polyraptor"], text: "Hold [[Polyraptor]] until a wipe is used up." }, { cards: ["Moonmist"], text: "Keep [[Moonmist]] up when the table swings back." }],
  },
  landKeep: "Keep three or four lands: Ghalta wants a fast five.",
  keyCards: [
    { card: "Avenger of Zendikar", claims: ["wincon"], job: "Fills the board in one turn." },
    { card: "Polyraptor", claims: ["value"], job: "Copies itself through every blocker." },
    { card: "Swords to Plowshares", claims: ["removal"], job: "Clears the one blocker that matters." },
    { card: "Path to Exile", claims: ["removal"], job: "A second clean answer." },
    { card: "Wizard's Staff", claims: ["value"], job: "Keeps the hand full." },
  ],
  weaknesses: ["Folds to a board wipe with no card draw.", "Slow against fliers."],
  cards: cardsOf(GH),
};
const MM = ["The Wise Mothman", "Counterspell", "Heartless Act", "Cemetery Prowler", "All Is Dust", "Flickering Hound", "Avenger of Zendikar"];
const mothman: any = {
  verdicts: VERD,
  overview: "Rad counters mill the table and grow your mutants. [[The Wise Mothman]] turns every nonland card milled into +1/+1 counters, and [[Heartless Act]] keeps the board clear while they grow.",
  primer: {
    strategy: ["Spread rad counters early with cheap creatures.", "[[The Wise Mothman]] grows the board each turn the rads trigger.", "Swing wide once [[Avenger of Zendikar]] lands."],
    mulligan: { keep: ["Three lands and a two-drop."], sendBack: ["No black or green source."] },
    tips: [{ cards: ["Counterspell"], text: "Hold [[Counterspell]] for a wipe aimed at your board." }, { cards: ["Cemetery Prowler"], text: "[[Cemetery Prowler]] eats what the rads milled." }],
  },
  landKeep: "Keep three lands: the curve tops out at five.",
  alternate: "[[Flickering Hound]] leads the same rads plan with more card flow and less board.",
  keyCards: [
    { card: "The Wise Mothman", claims: ["engine"], job: "Turns milled cards into counters." },
    { card: "Heartless Act", claims: ["removal"], job: "Clean removal at two." },
    { card: "Counterspell", claims: ["protection"], job: "Protects the board." },
    { card: "All Is Dust", claims: ["wipe"], job: "Resets the table." },
    { card: "Cemetery Prowler", claims: ["value"], job: "Grows off the graveyards." },
  ],
  weaknesses: ["Slow if the rads come late.", "Little lifegain."],
  cards: cardsOf(MM),
};

function App() {
  const noop = () => {};
  let m: React.ReactNode;
  if (FIX.kind === "overview") {
    m = <SynopsisModal synopsis={{ id: "s1", fingerprint: "l", contractVersion: 13, createdAt: new Date(Date.now() - 2 * 864e5), content: ghalta } as any}
      stale={false} deckName="HD - Ghalta stomps" commanderId="o-ghalta-primal-hunger" commanderArt="/art/crop-ghalta.jpg" art={artOf(GH) as any}
      evidenceNames={{}} busy={false} action={null} onRetry={null} retryNote={null} spent={false} onClose={noop} />;
  } else if (FIX.kind === "version") {
    m = <VersionSynopsisModal versionNumber={3} committedAt={new Date("2026-11-18T19:00:00Z")} content={ghalta} contractVersion={13}
      commanderId="o-ghalta-primal-hunger" {...(FIX.art ? { commanderArt: "/art/crop-ghalta.jpg" } : {})} art={artOf(GH) as any} evidenceNames={{}} onClose={noop} />;
  } else {
    m = <PreconSynopsisModal preconName="Mutant Menace" content={mothman} contractVersion={13} commanderId="o-the-wise-mothman"
      {...(FIX.art ? { commanderArt: "/art/a-mothman.jpg" } : {})} art={artOf(FIX.noCard ? MM.slice(1) : MM) as any} evidenceNames={{}} onClose={noop} />;
  }
  return <CardDetailProvider fetchCard={async () => null}><HoverPreviewProvider>{m}</HoverPreviewProvider></CardDetailProvider>;
}
createRoot(document.getElementById("root")!).render(<App />);
