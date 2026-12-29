import { REFUND_BELOW_SHARE } from "../tuning/refund";
import type { FitsPick, PlanSource } from "./fits-read";
import { FITS_READ_REAP_MS } from "./fits-read-limits";

/** A pick as stored: with the plan source its sentence was written from, kept for a look at old reads. No screen draws it. */
export type StoredFitsPick = FitsPick & { planSource: PlanSource };

/**
 * The one cut a read includes (Hugh, 2026-12-28), for the deck the player picks. Null until they ask. A failed one is not used up:
 * they may ask again, for this deck or another. `tries` counts the failed ones since the read, or since they last rested.
 */
export type IncludedCut = {
  deckId: string;
  status: "pending" | "done" | "failed";
  /** The ledger row of the try: the guard every write of its outcome carries. */
  callId: string;
  startedAt: string;
  tries: number;
  /** Where a pending try has got to (`CutStep`), as the run writes it. */
  step?: CutStep;
  oracleId?: string;
  reason?: string;
};

/** The steps of finding a cut, in order: the deck's evidence is read, the cards are weighed, and the pick is checked against its text. */
export const CUT_STEPS = ["reading", "weighing", "checking"] as const;
export type CutStep = (typeof CUT_STEPS)[number];

/** The included cut as the view draws it. */
export type FitsCutView = { deckId: string; state: "finding"; step: CutStep; /** How long it has been out, by the server's clock. */ waitedMs?: number } | { deckId: string; state: "failed" } | { deckId: string; state: "found"; oracleId: string; reason: string };

/** A pending try older than the reaper's age belongs to a process that is gone, so it reads as failed. */
export function fitsCutView(cut: IncludedCut | null | undefined, now: Date): FitsCutView | null {
  if (!cut) return null;
  if (cut.status === "done" && cut.oracleId) return { deckId: cut.deckId, state: "found", oracleId: cut.oracleId, reason: cut.reason ?? "" };
  return cut.status === "pending" && !cutAbandoned(cut, now) ? { deckId: cut.deckId, state: "finding", step: cut.step ?? "reading", waitedMs: now.getTime() - Date.parse(cut.startedAt) } : { deckId: cut.deckId, state: "failed" };
}

export const cutAbandoned = (cut: Pick<IncludedCut, "startedAt">, now: Date): boolean => now.getTime() - Date.parse(cut.startedAt) > FITS_READ_REAP_MS;

/**
 * Find a deck read's stored state, pure and client-safe: what the view draws from the reader's
 * rows for one card (handoff §5 and §6, brief locks 4 and 6).
 */

/** A settled read, as stored. */
export type StoredFitsRead = {
  readId: string;
  outcome: "picks" | "noFit";
  picks: StoredFitsPick[];
  /** The included cut: null while the player has not asked for it. */
  cut: FitsCutView | null;
  refunded: boolean;
  at: string;
  /** Every candidate deck it was run over. */
  candidates: number;
  /** Candidate decks whose inputs changed since the read, and why: a new Overview (handoff P3g) or
   *  anything else about the deck (P10). Their rows are out of date. */
  changed: { deckId: string; reason: "overview" | "deck" }[];
  /** A deck joined or left the candidates since the read (handoff P10a, P10b). */
  setChanged: boolean;
  /** Candidates that now HOLD the card: the reader took it, through this read or the free list.
   *  Resolved, not changed (handoff audit F2): neither a set change nor a stale row. */
  resolved: string[];
  /** Shown again free, with no press, only when nothing above moved (lock 6). */
  current: boolean;
};

export type FitsReadView = {
  /** A run in flight for this reader and card (lock 5). `candidates`: the decks it was started over (its own row's), null when the row recorded none. */
  pending: { readId: string; startedAt: string; candidates: number | null } | null;
  /** The newest settled read, current or out of date. */
  stored: StoredFitsRead | null;
  /** The newest row, when it is a failure newer than `stored` (handoff P7). */
  failed: { at: string; errorClass: string | null } | null;
};

/** Which stored decks changed, and whether the candidate set moved, against the current hashes. */
export function staleness(
  stored: Readonly<Record<string, string>>,
  current: Readonly<Record<string, string>>,
  holding: ReadonlySet<string> = new Set(),
) {
  const half = (h: string) => h.split(".");
  const resolved = Object.keys(stored).filter((id) => holding.has(id)).sort();
  const changed = Object.keys(stored).filter((id) => !holding.has(id) && id in current && current[id] !== stored[id]).sort()
    .map((deckId) => {
      const [planWas, restWas] = half(stored[deckId]);
      const [planNow, restNow] = half(current[deckId]);
      return { deckId, reason: planWas !== planNow && restWas === restNow ? "overview" as const : "deck" as const };
    });
  const a = Object.keys(stored).filter((id) => !holding.has(id));
  const b = Object.keys(current).filter((id) => !holding.has(id));
  const setChanged = a.length !== b.length || a.some((id) => !(id in current));
  return { changed, setChanged, resolved };
}

/**
 * Whether a read's unit comes back (lock 4): a failure or a no fit always; a read with picks when
 * fewer than a third of the decks the model named held up. Refund-floor's share, never its floor of
 * three: one or two true fits are a complete answer here.
 */
export function readRefunds(outcome: "picks" | "noFit" | "failed", kept: number, returned: number): boolean {
  if (outcome !== "picks") return true;
  return returned > 0 && kept / returned < REFUND_BELOW_SHARE;
}

export type FitsReadRow = {
  id: string;
  status: "pending" | "done" | "failed";
  outcome: "picks" | "noFit" | null;
  errorClass: string | null;
  refunded: boolean;
  createdAt: Date;
  finishedAt: Date | null;
  candidateHashes: Record<string, string>;
  picks: StoredFitsPick[];
  includedCut?: IncludedCut | null;
  /** The prompt version the row was read under: rows from before it left the hash carry it inside. */
  promptVersion: number;
};

/**
 * The current hashes to judge one stored row against. A row written with the prompt version INSIDE its hash is
 * judged on the part that never held it: where its stored half still equals the legacy form of today's deck,
 * the deck has not moved, so today's hash is taken as the stored half (a bumped prompt alone stales nothing);
 * the plan half is today's, so a new Overview still reads as one.
 */
function againstRow(
  row: FitsReadRow,
  current: Readonly<Record<string, string>>,
  legacyCurrent: ((promptVersion: number) => Readonly<Record<string, string>>) | undefined,
): Readonly<Record<string, string>> {
  const legacy = legacyCurrent?.(row.promptVersion);
  if (!legacy) return current;
  const out: Record<string, string> = { ...current };
  for (const [id, was] of Object.entries(row.candidateHashes)) {
    if (!(id in current) || !(id in legacy)) continue;
    const [planNow] = current[id].split(".");
    const restWas = was.split(".")[1];
    if (restWas === legacy[id].split(".")[1]) out[id] = `${planNow}.${restWas}`;
  }
  return out;
}

/** The view from a reader's rows for one card, newest first, against the current candidate hashes. */
export function fitsReadView(
  rows: readonly FitsReadRow[],
  current: Readonly<Record<string, string>>,
  /** The decks that hold the card now (`loadFits`' `holds`). */
  holding: ReadonlySet<string> = new Set(),
  /** The older hash form (prompt version inside) for a given version, to recognise rows written before it left. */
  legacyCurrent?: (promptVersion: number) => Readonly<Record<string, string>>,
  now: Date = new Date(),
): FitsReadView {
  const pendingRow = rows.find((r) => r.status === "pending") ?? null;
  const doneRow = rows.find((r) => r.status === "done") ?? null;
  const newestSettled = rows.find((r) => r.status !== "pending") ?? null;
  let stored: StoredFitsRead | null = null;
  if (doneRow) {
    const { changed, setChanged, resolved } = staleness(doneRow.candidateHashes, againstRow(doneRow, current, legacyCurrent), holding);
    stored = {
      readId: doneRow.id,
      outcome: doneRow.outcome === "noFit" ? "noFit" : "picks",
      // A cut stored on a pick is from before the included one, chosen by a call that no longer runs.
      picks: doneRow.picks.map((p) => ({ ...p, cut: null })),
      cut: fitsCutView(doneRow.includedCut, now),
      refunded: doneRow.refunded,
      at: (doneRow.finishedAt ?? doneRow.createdAt).toISOString(),
      candidates: Object.keys(doneRow.candidateHashes).length,
      changed,
      setChanged,
      resolved,
      current: changed.length === 0 && !setChanged,
    };
  }
  const failed = newestSettled && newestSettled.status === "failed" && newestSettled !== doneRow
    && (!doneRow || newestSettled.createdAt > doneRow.createdAt)
    ? { at: (newestSettled.finishedAt ?? newestSettled.createdAt).toISOString(), errorClass: newestSettled.errorClass }
    : null;
  return {
    pending: pendingRow ? { readId: pendingRow.id, startedAt: pendingRow.createdAt.toISOString(), candidates: Object.keys(pendingRow.candidateHashes).length || null } : null,
    stored,
    failed,
  };
}
