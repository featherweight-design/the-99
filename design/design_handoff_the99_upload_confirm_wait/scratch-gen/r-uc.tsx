// Upload confirmation R1: shipped components SSR'd with shipped CSS. PFX=a working tree (AFTER), PFX=b base (BEFORE).
import { renderToString } from "react-dom/server";
import { writeFileSync, mkdirSync } from "node:fs";
import type { ReactNode } from "react";
import { NavRail, TabBar, MobileHeader } from "../src/components/shell/nav";
import { CardDetailProvider } from "../src/components/cards/card-detail-provider";
import { UploadChoice, ChoiceFoot } from "../src/components/collection/upload-choice";
import { ReviewScreen } from "../src/components/collection/review-screen";
import { LoadingScreen } from "../src/components/shell/loading-screen";
import { STEP_FRAME, STEP_BODY } from "../src/components/collection/review-parts";
import { ArrivalsSummary } from "../src/components/collection/arrivals-summary";
import { CommandersLineView } from "../src/components/collection/commanders-line";
import { collectionEditCopy } from "../src/lib/copy/collection-edit";

const OUT = process.env.PFX ?? "a";
mkdirSync("dz/frames", { recursive: true });
const G = globalThis as any; G.__EAGER = true;
const frames: any[] = [];
const ONLY = process.argv[2];
function app(id: string, dev: "phone" | "desk", main: () => ReactNode, vh?: number) {
  if (ONLY && !id.includes(ONLY)) return;
  G.__PATH = "/collection/replace"; G.__AV = { initials: "WC", art: null };
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  const door: any = { adminDoor: false, adminEnv: null, credits: null };
  writeFileSync(`dz/frames/${OUT}-${id}.html`, renderToString(
    <CardDetailProvider fetchCard={async () => null}>
      <div className="flex min-h-dvh flex-1">
        <NavRail locked={false} openLock={null as any} theme="amonkhet" {...door} friendsMoment={false} badges={badges} />
        <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
          <MobileHeader theme="amonkhet" {...door} />
          <main className="relative flex min-w-0 flex-1 flex-col"><section className="flex flex-1 flex-col">{main()}</section></main>
        </div>
        <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
      </div>
    </CardDetailProvider>,
  ));
  frames.push({ id: `${OUT}-${id}`, dev, vh });
}
const both = (id: string, f: () => ReactNode, vd = 860, vp = 844) => { app(`${id}-desk`, "desk", f, vd); app(`${id}-phone`, "phone", f, vp); };

const FILE = "moxfield_haves_2026-12-04.csv";
const PREV0: any = { uploadId: "u1", matchedCardCount: 1890, skippedByDesignCount: 0,
  parseErrors: [{ line: 412, reason: "No card name in this line" }, { line: 1288, reason: "Quantity is not a number" }],
  unmatchedRows: [{ name: "Jace, the Mind Sculptr", setCode: "wwk", line: 88, quantity: 1 }, { name: "Lightning Bolt (Showcase)", setCode: "sld", line: 903, quantity: 2 }],
  currentCollectionCount: 0, filename: FILE, rowCount: 1904 };
const PREVR: any = { ...PREV0, currentCollectionCount: 2733 };
const FACTS: any = { editsSinceUpload: 14, lastUploadAt: "2026-11-12T21:00:00Z", historyReaches: true };
const SYNC: any = { unavailable: null, anchorAt: "2026-11-12T21:00:00Z", figure: { before: 2733, after: 2860 }, note: null, next: { kind: "sync" }, stale: null, followUp: null };
const choice = (reading?: any) => () => <UploadChoice filename={FILE} rows={1904} replaceBefore={2733} replaceAfter={2790} addBefore={2733} addAfter={4402} facts={FACTS} overlap={{ held: 1610, of: 1904 }} sync={SYNC} picked={null} onPick={() => {}} onContinue={() => {}} onCancel={() => {}} {...(reading ? { reading } : {})} />;
const review = (p: any) => () => <ReviewScreen preview={p} onCancel={() => {}} onContinue={() => {}} change={null} mode="replace" />;

const lr = (i: number, name: string, before: number, after: number, edited = false): any => ({ oracleId: "x" + i, name, setCode: "cmm", collectorNumber: String(i), finish: "nonfoil", before, after, edited });
const NAMES = ["Sol Ring", "Arcane Signet", "Command Tower", "Esper Sentinel", "Swords to Plowshares", "Heartless Act", "Cyclonic Rift", "Rhystic Study", "Smothering Tithe", "Counterspell"];
const list = (n: number, total: number, f: (i: number) => any) => ({ total, rows: Array.from({ length: n }, (_, i) => f(i)) });
const DETAIL: any = { unchanged: 1712, up: 120, down: 22, leaving: 31, copiesBefore: 2733, copiesAfter: 2790, newHoldings: 67, distinctCards: 173, overlap: { held: 1610, of: 1904 }, allOwned: false,
  lists: { leaving: list(10, 31, (i) => lr(i, NAMES[i], 1, 0, i === 1)), down: list(3, 22, (i) => lr(20 + i, NAMES[(i + 4) % 10], 3, 1)), up: list(4, 120, (i) => lr(40 + i, NAMES[(i + 6) % 10], i ? 1 : 0, 2)) } };
const CHANGE: any = { data: { raised: 120, lowered: 53, decks: [], editsSinceUpload: 14, lastUploadAt: "2026-11-12T21:00:00Z", historyReaches: true, detail: DETAIL },
  decks: [{ deckId: "d1", deckName: "Ashen Banner Parade", oracleId: "x1", cardName: "Arcane Signet", short: 1 }], fresh: new Set(), changed: false, failure: null };
both("V", () => <ReviewScreen preview={PREVR} onCancel={() => {}} onContinue={() => {}} change={CHANGE} mode="replace" step="STEP 3 OF 4" />, 1000);

// ---------- First-import receipt (R1b) ----------
const SUM0: any = { version: 3, totalBefore: 0, totalAfter: 1890, arrived: 1890, left: 0, issues: { unmatched: 2, parseErrors: 2 }, cleared: [], still: [], contested: [], nowShort: [], names: { cards: {}, decks: {} } };
const receipt = (line: ReactNode) => () => <div className="flex flex-col"><ArrivalsSummary {...({ first: true } as any)} summary={SUM0} contested={[]} addedCopy chooser={{}} sync={null} mode="replace" filename={FILE} stampDate="Dec 4, 2026" commandersLine={line} /></div>;
both("R0", receipt(null), 640);
both("R47", receipt(<CommandersLineView count={47} />), 640);
if (OUT === "a") {
  both("RC", receipt(<CommandersLineView count={"counting" as any} />), 640);
  both("RN", receipt(<CommandersLineView count={null as any} />), 640);
}

// Shared by BEFORE and AFTER: the first upload's loaded review (title), the repeat choice loaded.
both("F2", review(PREV0), 1000);
both("C3", choice(), 900);

if (OUT === "b") {
  // Shipped repeat wait: the crown loading screen with Continue held.
  const crown = () => (
    <section className={STEP_FRAME}>
      <div className={`flex flex-1 flex-col gap-[14px] ${STEP_BODY}`}>
        <LoadingScreen copy={{ heading: collectionEditCopy.upload.preparing, status: `${collectionEditCopy.upload.step(2, 4)} · ${FILE}` }} watch={false} />
      </div>
      <ChoiceFoot next={collectionEditCopy.upload.nextReplace} continueLabel={collectionEditCopy.upload.continueReplace} continueDisabled onContinue={() => {}} onCancel={() => {}} />
    </section>
  );
  both("CW", crown);
} else {
  const { FirstReviewReading } = require("../src/components/collection/upload-reading");
  both("F1", () => <FirstReviewReading filename={FILE} onCancel={() => {}} />);
  both("F3", () => <FirstReviewReading filename={FILE} failure={{ kind: "noColumn", column: "Quantity", app: "Moxfield" }} onCancel={() => {}} />);
  both("C1", choice({ stage: "reading" }), 900);
  both("C2", choice({ stage: "comparing" }), 900);
  both("C4", choice({ failure: { kind: "notUtf8" } }), 900);
  app("X1-phone", "phone", () => <FirstReviewReading filename={FILE} failure={{ kind: "noCards" }} onCancel={() => {}} />);
  app("X2-phone", "phone", () => <FirstReviewReading filename={FILE} failure={{ kind: "upload" }} onCancel={() => {}} />);
  app("X3-phone", "phone", () => <FirstReviewReading filename={FILE} failure={{ kind: "noColumn", column: "Name" }} onCancel={() => {}} />);
}
writeFileSync("dz/frames.json", JSON.stringify(frames.concat(OUT === "a" ? [] : []), null, 0));
// merge frame lists across the two passes
import { existsSync, readFileSync } from "node:fs";
const all = existsSync("dz/frames-all.json") ? JSON.parse(readFileSync("dz/frames-all.json", "utf8")) : [];
const ids = new Set(frames.map((f) => f.id));
writeFileSync("dz/frames-all.json", JSON.stringify(all.filter((f: any) => !ids.has(f.id)).concat(frames)));
