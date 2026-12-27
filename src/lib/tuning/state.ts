import type { TuningCitation } from "../../db/schema";
import type { Availability } from "../decks/availability";
import type { PriceFact } from "../decks/price";
import type { Allowance } from "../model/allowance-rule";
import type { ValidationReport } from "./validate";
import type { CardTypeGroup } from "../decks/grouping";
import type { MixRole } from "../decks/mix";

/**
 * What the tuning panel and `runTuning` read. Types only, and pure, so the gate and the panel
 * compile without the server read that fills them (`src/lib/decks/tuning-read.ts`, PR C).
 */

/**
 * A swap from before the two lists (prompt version 7 and earlier): one cut, one add, one rationale
 * for the pair. Still stored and still drawn, as the swap card; no new run writes one.
 * The only shape the swap card renders: it does no lookups of its own.
 */
export type PairItem = {
  /** Absent on a pair: what tells it from a `LineItem`. */
  side?: undefined;
  id: string;
  addOracleId: string;
  addName: string;
  addTypeLine: string;
  cutOracleId: string;
  cutName: string;
  rationale: string;
  rationaleShort: string;
  evidence: TuningCitation[];
  position: number;
  verdict: "pending" | "accepted" | "dismissed";
  /** Printed art for the two thumbnails and the hover preview. Null when the catalog has none. */
  addImageUri: string | null;
  cutImageUri: string | null;
  /** Facts about the collection, never a ranking. */
  owned: boolean;
  ownedQuantity: number;
  /** The add's claim picture from this deck's vantage, drawn with the shipped marks. Null when
   *  the player owns no copy: an unowned add draws the buy tag instead. */
  availability: Availability | null;
  /** The add's price row, for the shipped buy tag, which judges it against `TuningState`'s
   *  `newestPriceAsOf`. Null when the feed has never listed it. */
  price: PriceFact | null;
  /** The bracket flag: the deck's permits with this swap, or null when it moves nothing. */
  bracketAfter: number[] | null;
  /** Whether the swap can still be made: the deck still holds the cut, and does not already
   *  hold the add (a basic excepted). Design's `no longer applies` row; apply refuses one that
   *  does not, whatever the panel drew. */
  applies: boolean;
  /** Which half of `applies` failed, for the row's sentence: the cut left, or the add is in. */
  cutInDeck: boolean;
  /** The deck already holds the add (an applied swap, or a basic). Its claim is then read with this
   *  deck's own ask subtracted, so `free === 0` means "holds what it needs", not contention. */
  addInDeck: boolean;
  /** The player has locked the cut since the run (Locked, F4): the third reason a row no longer
   *  applies, and the one it names first, since the cut is still in the deck. */
  cutLocked: boolean;
};

/**
 * One line of the two lists (sub-project 8): an ADDITION to the deck or a CUT from it, with its
 * own rationale and citations (Design's B10, "one rationale per card"). The card is the add for
 * an addition and the cut for a cut; the line does no lookups of its own either.
 */
export type LineItem = {
  side: "add" | "cut";
  id: string;
  cardOracleId: string;
  cardName: string;
  cardTypeLine: string;
  /** Printed art for the thumbnail and the hover preview. Null when the catalog has none. */
  cardImageUri: string | null;
  rationale: string;
  rationaleShort: string;
  evidence: TuningCitation[];
  position: number;
  verdict: "pending" | "accepted" | "dismissed";
  /** Facts about the collection. Meaningful for an addition only; a cut is in the deck already. */
  owned: boolean;
  ownedQuantity: number;
  /** An addition's claim picture from this deck's vantage; null when unowned or for a cut. */
  availability: Availability | null;
  /** An addition's price row, for the shipped buy tag. Null for a cut and when never listed. */
  price: PriceFact | null;
  /** The deck's permits with this line applied alone, or null when it moves nothing. */
  bracketAfter: number[] | null;
  /** Whether the line can still be made: an addition's card is not in the deck (a basic excepted),
   *  a cut's card still is and is not locked. Apply refuses a line that does not, whatever was drawn. */
  applies: boolean;
  /** The deck holds the card now. */
  inDeck: boolean;
  /** The player has locked a cut's card since the run (Locked, F4). Always false for an addition. */
  locked: boolean;
  /** Suggested changes v2 (handoff H5, G2): the card's type group (`cardTypeGroup`) and the shelf role it fills by the
   *  deck page's own role counter (`roleCounterFor`; null for a card that fills none). Absent on a v10 line. */
  typeGroup?: CardTypeGroup;
  role?: MixRole | null;
  /** Suggested changes v2: the card is a Game Changer, so its line draws the mark. Absent otherwise. */
  gameChanger?: boolean;
  /** Suggested changes v2 (H4): the player's pick, kept across leaving, a return and an Undo. Absent on a v10 line. */
  picked?: boolean;
  /** Suggested changes v2 (spec §7a): the one applied set this line belongs to, which its one Undo reverts; null while
   *  open. Absent on a v10 line. */
  applySet?: string | null;
  /** Suggested changes v2: when the line was answered (ISO), for History B's "Applied … on Oct 26". Absent on a v10 line. */
  verdictAt?: string | null;
};

export type TuningItem = PairItem | LineItem;

/** True for a line of the two lists, false for a pair from an earlier run. */
export const isLine = (item: TuningItem): item is LineItem => item.side !== undefined;

export type TuningRun = {
  id: string;
  status: "pending" | "ok" | "failed" | "cancelled";
  errorClass: string | null;
  createdAt: Date;
  droppedCount: number;
  /** What the run measured about its own answer (H35, PR 4a). Null or absent for a run
   *  persisted before the column existed, or a test fixture that predates it. */
  validationReport?: ValidationReport | null;
  /** Suggested changes v2's count (plan P1): set on a v2 run, null on v10's. */
  requestedCount?: number | null;
};

export type TuningState = {
  /** The newest run of any status, or null for a deck that has never generated. */
  run: TuningRun | null;
  items: TuningItem[];
  /** The report belonging to the SAME run `items` came from (the newest OK run), never the
   *  newest run of any status — those differ whenever a retry failed, and `run`'s own report
   *  would then describe an attempt that produced none of what is shown. "Additional notes"
   *  (H35, PR 4b): what `ReadFrom`'s "your notes" line reads. Null for a run persisted before
   *  the column existed, same as every other optional field on `ValidationReport`. */
  itemsValidationReport: ValidationReport | null;
  /** That run was asked for each list most impactful first (`STRONGEST_FIRST_FROM`), so its lists are drawn in its own order.
   *  Absent on an older run, whose lists the panel groups. */
  itemsStrongestFirst?: boolean;
  /** The newest ok run's fingerprint, or null if there has never been one. */
  lastOkFingerprint: string | null;
  /** That same row's `createdAt`. Null exactly when lastOkFingerprint is. */
  lastOkAt: Date | null;
  /** lastOkFingerprint !== the fingerprint passed in — the PLAYER changed something. */
  stale: boolean;
  /** The newest ok run's prompt or profile version differs from the current one — the MODEL's
   *  inputs moved, not the deck's. Reopens the gate as its own reason; never folded into `stale`.
   *  Named for what moved, because a deck has versions too and `retired` is about those. */
  modelVersionMoved: boolean;
  /** A deck version committed since the newest ok run: the set was read against the deck as it
   *  stood then (`from`, null for a deck that had no version yet) and the deck is now at `to`.
   *  Design's "retired by a commit" state. It reopens the gate: a commit is a new baseline even
   *  when the list did not move, so `Suggest changes` is not refused as "nothing changed". */
  retired: { from: number | null; to: number } | null;
  /** The reader's shared model allowance — tuning and the synopsis together. */
  allowance: Allowance;
  /** What the evidence will hold, for the panel's copy. Gates nothing. */
  gameCount: number;
  /** The reader's Suggested changes runs that found nothing in the last day, once the next one would keep a credit
   *  (`v2/misses.ts`): the form says so before the press. Absent below that. */
  misses?: number;
  /** The price table's newest `as_of`, which the buy tag measures a price's liveness against. */
  newestPriceAsOf: Date | null;
  /** Every card but the commander is locked (Locked, never cut): the commander's name, for the
   *  lead. Nothing could be cut, so the run is refused before any credit is reserved. Absent or
   *  null otherwise. */
  allLocked?: string | null;
  /** A past run the reader opened from History (re-review): `items` are THAT run's, whatever
   *  newer run exists. Absent or null for the panel's ordinary newest-ok-run read. Each line's
   *  `applies` is read live, so a swap the deck has moved past shows as no longer applying. */
  review?: {
    runId: string; at: Date; readVersion?: number | null;
    /** How many cards the list has moved since the run read it (History C's "changed by N cards"); null when that cannot
     *  be said (a run saved before its list was stored, or none moved). */
    moved?: number | null;
  } | null;
  /**
   * A Suggested changes v2 run still being made (plan P3): its lines saved so far, which list is in and which is being
   * refilled, so the panel's poll draws the additions while the cuts are made. Null with no such run. `items` above
   * stay the last finished run's.
   */
  live?: TuningLive | null;
  /** What the player asked the run `items` came from (a v2 run's count, request, bracket aim and limits), for the results'
   *  You asked. Null or absent for a v10 run's items, and with no items. */
  itemsAsk?: V2Ask | null;
};

/** A Suggested changes v2 run's ask, as stored on the run (spec §8): N, the typed request, the bracket aim and the limits it
 *  read. */
export type V2Ask = {
  runId: string;
  requestedCount: number;
  request: string | null;
  /** The strategy the run was aimed at, by name. Its cards set the count. */
  toward?: string;
  /** `low`: Keep on a deck read as a range, the range's bottom. */
  bracket: { choice: "keep" | "down" | "up"; target: number; low?: number } | null;
  restrictions: { capCents: number | null; sets: readonly string[]; ownedOnly: boolean; otherDecks?: boolean } | null;
  /** What the run's own `model_calls` row holds or charged (`runUnits`): 2, or 1 for a run that
   *  settled for less (`few`, `miss`) and for one from before every run cost 2. The receipts and refund lines say this, never the current price of `requestedCount`. */
  units: number;
  /** It charged 1 of its 2 credits: it left fewer than 5 swaps (`FEW_UNITS`). */
  few?: true;
  /** It found nothing to apply and charged 1 of its 2 credits all the same (`v2/misses.ts`). */
  miss?: true;
};

export type TuningLive = {
  runId: string;
  /** `cuts` once the additions are in. */
  phase: "additions" | "cuts";
  in: { add: boolean; cut: boolean };
  refilling: { add: boolean; cut: boolean };
  items: TuningItem[];
  /** When the prices on `items` were read, as `TuningState.newestPriceAsOf` is for the last set's. */
  newestPriceAsOf: Date | null;
  /** What the player asked this run, for the wait's You asked. Absent from a read made before PR 6. */
  ask?: V2Ask;
  /** What the cut call asked for, once it has started (`V2RunReport.cutAsk`). */
  cutAsk?: number;
  /** The Maybeboard's cards when the run started (`V2RunReport.maybeIds`), so an addition among them is marked as it lands. */
  maybeIds?: readonly string[];
};
