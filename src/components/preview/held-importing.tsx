"use client";
// Adding cards, when it goes wrong: a collection file, a decklist and the scanner, on the admin's preview screens.
import { ArrivalStrip } from "../decks/arrival-strip";
import { FailureBanner, ImportEntry, ParsingBlock, type Failure } from "../decks/import-entry";
import { ImportNoCommander } from "../decks/import-no-commander";
import { FirstReviewReading, type ReadFailure } from "../collection/upload-reading";
import { ScannerView } from "../collection/scan/scanner-view";
import { ScannerView as ShippedScannerView } from "../collection/scan/scanner-view-shipped";
import { useScannerRelease } from "../collection/scanner-release-scope";
import type { ScanGuess, ScanLoading, ScanPanel } from "../collection/scan/scan-view";
import { SAMPLE_CARDS, type SampleCard } from "../../lib/preview/sample-cards";
import type { StateOf } from "../../lib/preview/screens";

const nothing = () => {};

const READ: Record<Exclude<StateOf<"importFile">, "reading">, ReadFailure> = {
  noNames: { kind: "noColumn", column: "Name", app: null },
  noCounts: { kind: "noColumn", column: "Quantity", app: null },
  notText: { kind: "notUtf8" },
  noCards: { kind: "noCards" },
  noMatch: { kind: "noMatch", rows: 214 },
  noMatchList: { kind: "noMatch", rows: 12, list: true },
  uploadFailed: { kind: "upload" },
};

export function HeldImportFile({ state }: { state: StateOf<"importFile"> }) {
  return (
    <FirstReviewReading
      filename={state === "noMatchList" ? "paste.txt" : "collection.csv"}
      state={state === "reading" ? { stage: "reading" } : { failure: READ[state], onChoose: nothing, onPaste: nothing, onRetry: state === "uploadFailed" ? nothing : undefined }}
      onCancel={nothing}
    />
  );
}

const DECK: Record<Exclude<StateOf<"importDeck">, "noCommander" | "linkTab" | "linkGetting" | "linkArrived">, Failure> = {
  wrongFile: { kind: "fileRejected", ext: ".pdf", size: "2.4 MB" },
  noneMatched: { kind: "noneMatched", lineCount: 99 },
  noCards: { kind: "empty" },
  badLine: { kind: "badCsv", detail: "Line 12 has no card name" },
  failed: { kind: "unexpected", detail: null },
  notAdded: { kind: "addFailed" },
  maybeAdded: { kind: "addUnsure" },
  linkCantOpen: { kind: "linkCantOpen" },
  linkNoAnswer: { kind: "linkNoAnswer" },
  linkNotDeck: { kind: "linkNotDeck" },
  linkMoxfield: { kind: "linkMoxfield" },
};

export function HeldImportDeck({ state }: { state: StateOf<"importDeck"> }) {
  // The page's own entry, whatever this account's switch says. Its Import button is live, as the page's is.
  if (state === "linkTab") return <ImportEntry links startOn="link" />;
  if (state === "linkGetting") return <div className="flex min-h-[420px]"><ParsingBlock link /></div>;
  if (state === "linkArrived") {
    return <ArrivalStrip onDismiss={nothing} importedLineCount={99} printings={{ kept: 31, notOwned: 6 }} from={{ href: "https://archidekt.com", cards: 99 }} />;
  }
  return (
    <div className="mx-auto w-full max-w-[720px] px-[16px] py-[20px]">
      {state === "noCommander" ? <ImportNoCommander lineCount={99} onBack={nothing} onStartFromCommander={nothing} /> : <FailureBanner failure={DECK[state]} onAction={nothing} />}
    </div>
  );
}

const card = (name: SampleCard, typeLine: string, more: Partial<ScanGuess> = {}): ScanGuess => ({ oracleId: name, name, typeLine, imageUri: SAMPLE_CARDS[name], ...more });
const SOL_RING = card("Sol Ring", "Artifact");
const PRINTINGS = new Map([[SOL_RING.oracleId, { label: "C21 · #263", setIcon: null, rarity: "uncommon", cents: 150 }]]);
const LOOKING: ScanPanel = { kind: "looking" };
/** What each state draws in the panel, every state named, so a new one with no drawing does not type-check. Null: the camera is blocked. */
const PANELS: Record<StateOf<"scanner">, ScanPanel | null> = {
  cameraBlocked: null, noWebcam: null,
  downloading: LOOKING, almostReady: LOOKING, reopening: LOOKING, looking: LOOKING, dark: LOOKING, darkNoLight: LOOKING,
  unsure: { kind: "unsure", agreeing: 1 },
  sure: { kind: "sure", guess: SOL_RING, held: false, again: null },
  sameCard: { kind: "added", guess: SOL_RING, count: 1, settling: false },
  secondCopy: { kind: "sure", guess: SOL_RING, held: false, again: { kind: "second", count: 1 } },
  notSure: { kind: "notSure", guesses: [SOL_RING, card("Mana Vault", "Artifact"), card("Thran Dynamo", "Artifact")], sleeves: true },
  token: { kind: "pickToken", guesses: [card("Goblin", "Token Creature — Goblin", { kind: "token", owned: 3 }), card("Treasure", "Token Artifact — Treasure", { kind: "token", owned: 0 })], listed: [0, 0] },
};
const LOADING: Partial<Record<StateOf<"scanner">, ScanLoading>> = {
  downloading: { kind: "download", done: 9_000_000, total: 21_000_000, firstLine: true },
  almostReady: { kind: "almost", done: 21_000_000, total: 21_000_000, firstLine: true },
  reopening: { kind: "reopen" },
};

export function HeldScanner({ state }: { state: StateOf<"scanner"> }) {
  const panel = PANELS[state];
  // The scanner this account has, until the release is everyone's.
  const release = useScannerRelease();
  const View = release ? ScannerView : ShippedScannerView;
  const layout = state === "noWebcam" ? "desk" : "phone";
  const view = (
    <View
      {...(release ? { printings: PRINTINGS } : {})}
      layout={layout}
      screen={panel === null ? { kind: "blocked" } : { kind: "scanning", panel, dark: state === "dark" || state === "darkNoLight" }}
      loading={LOADING[state] ?? null}
      // Auto puts a card on the list without asking; Normal is where the add presses' own words show.
      mode={state === "secondCopy" || state === "sameCard" ? "normal" : "fast"}
      torch={{ available: state !== "darkNoLight", on: false }}
      count={state === "looking" ? 0 : 12}
      onMode={nothing} onTorch={nothing} onClose={nothing} onReview={nothing} onHold={nothing} onAdd={nothing} onCancelHold={nothing}
      onPick={nothing} onNoneOfThese={nothing} onSkip={nothing} onChoosePhotos={nothing}
    />
  );
  // The phone's scanner fills the screen it is on: here, a phone-sized box.
  return layout === "desk"
    ? <div className="mx-auto w-full max-w-[560px] py-[24px]">{view}</div>
    : <div className="relative mx-auto my-[12px] h-[520px] md:h-[640px] w-full max-w-[430px] overflow-hidden md:rounded-[14px] md:border md:border-solid md:border-[color:var(--border)]">{view}</div>;
}
