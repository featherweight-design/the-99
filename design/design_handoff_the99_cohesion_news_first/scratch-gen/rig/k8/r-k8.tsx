import { app } from "./rig";
import type { ReactNode } from "react";
import { named } from "../src/lib/person-name/mint";
import { TradeBox, SideList, Card, type BoxCard, type TradeBoxProps } from "../src/components/social/trade-tab";
import { TradeSheet } from "../src/components/social/trade-sheet";
import { InviteQr } from "../src/components/social/invite-qr";
import { FriendLanding } from "../src/components/social/friend-landing";
import { FindingsBlock } from "../src/components/decks/findings-block";
import { COMMANDER, deckProfile, profileCard } from "../src/components/decks/__fixtures__/deck-profile";
import { WelcomeStrip } from "../src/components/welcome/welcome-strip";
import { welcomeSheet } from "../src/lib/payments/welcome-sheet";
import { writtenForYouCopy } from "../src/lib/copy/discovery";
import { ChooseResults } from "../src/components/intake/choose-results";
import { ReadScope } from "../src/components/intake/read-panel";
import { emptyParams } from "../src/lib/intake/params";
import { CardDetailProvider } from "../src/components/cards/card-detail-provider";
import type { ResultRow, ResultsPage } from "../src/lib/intake/rows";

const ART = (n: string) => `https://cards.example/art/crop-${n}.jpg`;
const id = (i: number) => `00000000-0000-4000-8000-0000000000${String(i).padStart(2, "0")}`;
const COLIN = named("Colin");

// Column wrapper: a bare frame at the device width, on the page ground.
const col = (w: number, children: ReactNode, pad = 16, bg = "var(--bg)") => (
  <CardDetailProvider fetchCard={async () => null}>
    <div style={{ width: w, minHeight: "100vh", background: bg, padding: pad, boxSizing: "border-box" }}>{children}</div>
  </CardDetailProvider>
);
const both = (name: string, path: string, body: (w: number) => ReactNode, vh: { desk: number; phone: number }) => {
  app(`${name}-desk`, "desk", path, () => col(1300, <div style={{ maxWidth: 720 }}>{body(1300)}</div>, 32), { bare: true, vh: vh.desk });
  app(`${name}-phone`, "phone", path, () => col(390, body(390)), { bare: true, vh: vh.phone });
};

// ---- Trade tab: one card taken out, one gone (art tiles and the list rows)
const them: BoxCard[] = [
  { oracleId: id(1), name: "Ghalta, Primal Hunger", imageUri: ART("ghalta"), typeLine: "Legendary Creature — Elder Dinosaur" },
  { oracleId: id(2), name: "Giada, Font of Hope", imageUri: ART("giada"), typeLine: "Legendary Creature — Angel", change: "removed" },
  { oracleId: id(3), name: "Lathliss, Dragon Queen", imageUri: ART("lathliss"), typeLine: "Legendary Creature — Dragon", gone: true },
];
const you: BoxCard[] = [
  { oracleId: id(4), name: "Zimone, Quandrix Prodigy", imageUri: ART("zimone"), typeLine: "Legendary Creature — Human Wizard" },
  { oracleId: id(5), name: "Sai, Master Thopterist", imageUri: ART("sai"), typeLine: "Legendary Creature — Human Artificer", change: "added" },
];
const cents = { [id(1)]: 412, [id(2)]: 1150, [id(3)]: 289, [id(4)]: 199, [id(5)]: 320 };
// The box's row draws 2 slots before it measures (SSR), so the box side holds the two out cards and the list holds all three.
const box: TradeBoxProps = {
  friend: COLIN, state: "theirs", fromThem: them.slice(1), fromYou: you, prices: { store: "manapool", cents, dated: null } as any, daysLeft: 9, busy: null,
  was: { them: 1851, you: 199, day: "Dec 14" }, onAnswer: () => {}, onCounter: () => {},
};
const ref = { current: null };
both("trade", "/friends/colin", () => (
  <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
    <div style={{ border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden", background: "var(--surface)" }}><TradeBox {...box} /></div>
    <div style={{ border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
      <SideList id="l" head="FROM COLIN · 3" cards={them} cents={cents} onClose={() => {}} onRemove={() => {}} panel={ref} />
    </div>
  </div>
), { desk: 680, phone: 760 });

// ---- Trade picker: a locked tile (every copy promised) beside live ones
const line = (i: number, name: string, art: string, over: any = {}) => ({ oracleId: id(i), name, imageUri: ART(art), typeLine: "Creature", colorIdentity: [], spare: 1, committed: 0, committedToReader: 0, onWishlist: false, ...over });
const ASH = { publicId: "7b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b", displayName: named("Ash"), commander: null };
const FRIEND = { publicId: "6b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b", displayName: COLIN, commander: null };
const PROMISE = { requestId: "9b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b", friend: ASH, at: "2026-11-26T18:00:00.000Z" };
const yours = [line(11, "Ghalta, Primal Hunger", "ghalta", { committed: 1 }), line(12, "Miku, Lost in Time", "miku"), line(13, "Jace, Vryn's Prodigy", "jace"), line(14, "Rootha, Mercurial Artist", "rootha")];
both("picker", "/friends/colin", () => (
  <TradeSheet friend={FRIEND as any} open={{ kind: "new", side: "you" }} held={false} theirSpares={[]} yourSpares={yours as any} offered={{}} promised={{ [id(11)]: [PROMISE] } as any} asked={{}}
    prices={{ store: "manapool", cents: {}, dated: null } as any} onClose={() => {}} onOpen={() => {}} />
), { desk: 900, phone: 1000 });

// ---- Invite QR, expired
const count = { left: 3, waiting: 0, liveQr: false, qrUntil: null, out: false };
const qr = { token: "A".repeat(43), url: `https://the-99.dev/join/${"A".repeat(43)}`, expiresAt: new Date("2026-12-19T12:00:00Z") };
both("qr", "/friends", () => (
  <div style={{ maxWidth: 420, margin: "0 auto", background: "var(--surface-raised)", borderRadius: 14, padding: 20, border: "1px solid var(--border)" }}>
    <InviteQr qr={qr} count={count} ended="expired" onEnded={() => {}} onMakeNew={() => {}} making={false} onDone={() => {}} />
  </div>
), { desk: 640, phone: 640 });

// ---- Friend card, expired (the landing page itself)
app("friend-desk", "desk", "/join/x", () => <FriendLanding token="AbCdEfGhIjKlMnOpQrStUv" nowMs={new Date("2026-10-15T21:41:00Z").getTime()} view={{ kind: "expired" }} />, { bare: true, vh: 860 });
app("friend-phone", "phone", "/join/x", () => <FriendLanding token="AbCdEfGhIjKlMnOpQrStUv" nowMs={new Date("2026-10-15T21:41:00Z").getTime()} view={{ kind: "expired" }} />, { bare: true, vh: 844 });

// ---- Findings block with empty findings (Analysis)
const PROFILE = deckProfile({
  cards: [COMMANDER, ...["rhystic", "rift", "drain", "thoracle", "consult", "vamp"].map((x) => profileCard(x))],
  gameChangerIds: new Set(["rhystic", "rift", "drain"]),
  tutorIds: new Set(["vamp"]),
  twoCardCombos: [{
    variantId: "1414-2269", cards: [{ oracleId: "thoracle", name: "Thassa's Oracle" }, { oracleId: "consult", name: "Demonic Consultation" }],
    produces: ["Win the game"], bracketTag: "ruthless", usesCommander: false, manaValueNeeded: 0, manaNeeded: null, steps: "", notablePrerequisites: "",
  } as any],
});
const FART = new Map([["rhystic", { name: "Rhystic Study", imageUri: ART("doom") }]]);
both("findings", "/decks/x/analysis", (w) => <div style={{ maxWidth: w > 400 ? 900 : undefined }}><FindingsBlock profile={PROFILE} art={FART as any} /></div>, { desk: 520, phone: 720 });

// ---- Welcome strip, used up (beside a held one for comparison)
const SHEET = welcomeSheet({ written: writtenForYouCopy.rows, cards: 0, decks: 0, groups: [] })!;
const facts = (over: any = {}) => ({ lot: "held", units: 15, left: 15, expiresAtMs: new Date("2026-11-20T18:00:00Z").getTime(), days: 30, teaser: true, free: 1, ...over });
both("welcome", "/", () => (
  <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
    <WelcomeStrip facts={facts({ lot: "usedUp", left: 0 }) as any} sheet={SHEET} place="dashboard" />
    <WelcomeStrip facts={facts({ lot: "usedUp", left: 0, teaser: false }) as any} sheet={SHEET} place="dashboard" />
  </div>
), { desk: 240, phone: 330 });

// ---- Help me choose results while the read runs
const NAMES = ["Ghalta, Primal Hunger", "Giada, Font of Hope", "Lathliss, Dragon Queen", "Zimone, Quandrix Prodigy", "Sai, Master Thopterist", "Miku, Lost in Time", "Rootha, Mercurial Artist"];
const ARTS = ["ghalta", "giada", "lathliss", "zimone", "sai", "miku", "rootha"];
const row = (i: number): ResultRow => ({
  oracleId: `0000aaaa-0000-4000-8000-${String(i).padStart(12, "0")}`, name: NAMES[i % 7], colorIdentity: ["G"],
  imageUri: ART(ARTS[i % 7]), artCropUri: ART(ARTS[i % 7]), mark: { kind: "free" }, themeFits: [{ slug: "dinosaurs", share: 0.5 - i * 0.03 }],
  cardFit: null, ownedSupport: 0, supportTotal: 0,
} as any);
const PAGE: ResultsPage = { order: "fit", tooNarrow: null, card: null, rows: Array.from({ length: 7 }, (_, i) => row(i)), hasMore: false, total: 7, gone: [], hiddenPicks: 0 } as any;
const choose = (w: number) => (
  <div style={{ maxWidth: w > 400 ? 1100 : undefined }}>
    <ReadScope initial="reading">
      <ChooseResults page={PAGE} params={{ ...emptyParams(), results: true, themes: ["dinosaurs"] }} themeLabels={{ dinosaurs: "Dinosaurs" }} cardName={null}
        queryString="t=dinosaurs&v=results" changeHref="/decks/new/choose?t=dinosaurs" deckNames={{}} />
    </ReadScope>
  </div>
);
app("choose-desk", "desk", "/decks/new/choose", () => col(1300, choose(1300), 32), { bare: true, vh: 1000 });
app("choose-phone", "phone", "/decks/new/choose", () => col(390, choose(390)), { bare: true, vh: 1400 });

// ---- The rule: one tile and one row in each state (in / out / gone), from the real trade components
const IN: BoxCard = { oracleId: id(21), name: "Ghalta, Primal Hunger", imageUri: ART("ghalta"), typeLine: "Legendary Creature — Elder Dinosaur" };
const OUT: BoxCard = { oracleId: id(22), name: "Giada, Font of Hope", imageUri: ART("giada"), typeLine: "Legendary Creature — Angel", change: "removed" };
const GONE: BoxCard = { oracleId: id(23), name: "Lathliss, Dragon Queen", imageUri: ART("lathliss"), typeLine: "Legendary Creature — Dragon", gone: true };
const NOART: BoxCard = { oracleId: id(24), name: "Arcane Signet", imageUri: null, typeLine: "Artifact", change: "removed" };
const head = (s: string) => <div style={{ font: "500 10px/1 var(--font-mono, monospace)", letterSpacing: ".12em", textTransform: "uppercase", color: "var(--fg-faint)", marginBottom: 10 }}>{s}</div>;
app("rule-desk", "desk", "/", () => col(1300, (
  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 28 }}>
    {[["in", IN], ["out (taken out)", OUT], ["gone", GONE], ["out, no art", NOART]].map(([label, c]: any) => (
      <div key={label}>
        {head(label)}
        <ul style={{ display: "flex", listStyle: "none", margin: 0, padding: 0, marginBottom: 18 }}><Card card={c} reserve={false} /></ul>
        <SideList id={`r${label}`} head="ROW" cards={[c]} cents={{ [c.oracleId]: 412 }} onClose={() => {}} panel={ref} />
      </div>
    ))}
  </div>
), 32), { bare: true, vh: 420 });
