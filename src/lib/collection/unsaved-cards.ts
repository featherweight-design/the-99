// The Add cards sheet's list, kept until it is saved or discarded (Hugh, 2026-12-30): a phone that closes the app
// mid-scan, a reload or a navigation used to take the whole list with it. Kept in this browser under the reader's own
// key, as recent card searches are, and cleared by Save, Discard, a pressed Sign out and Delete account. A session that
// ends by itself leaves it for the same reader's next sign-in.
//
// Storage can be missing, full or blocked, so every access is caught, and a write says whether it took: the sheet
// goes on warning before a tab closes when its list is not kept.
import type { AddLineState } from "./add-lines";

/** Bump when `AddLineState` changes in a way an older kept list cannot be read as. */
const VERSION = 1;
/** Browsers give a site about 5MB for everything it keeps: past this the scans' photos go, and the cards stay. */
const MAX_CHARS = 1_500_000;

/** A save that was sent: its action id and the exact payload it carried, so sending it again cannot add twice. */
export type SaveAttempt = { id: string; payload: string };

export type UnsavedCards = {
  lines: AddLineState[];
  /** The camera put a card on this list. */
  scanned: boolean;
  /** The last save sent for this list, whose answer never arrived. */
  attempt: SaveAttempt | null;
};

export const unsavedCardsKey = (userId: string) => `collection:unsaved-cards:${userId}`;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function isPrinting(v: unknown): boolean {
  return isObject(v) && typeof v.setCode === "string" && typeof v.collectorNumber === "string" && Array.isArray(v.finishes) && isObject(v.owned);
}

function isLine(v: unknown): v is AddLineState {
  return isObject(v)
    && typeof v.id === "string" && typeof v.oracleId === "string" && typeof v.name === "string" && typeof v.finish === "string"
    && Number.isInteger(v.quantity) && (v.quantity as number) >= 1
    && Array.isArray(v.choices) && v.choices.every(isPrinting)
    && (v.printing === null || isPrinting(v.printing))
    && (v.scan === undefined || (isObject(v.scan) && Array.isArray(v.scan.guesses)));
}

/** The kept list, or null when there is none or any part of it cannot be read: never half a list. */
export function parseUnsavedCards(raw: string | null): UnsavedCards | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!isObject(v) || v.v !== VERSION || !Array.isArray(v.lines) || v.lines.length === 0 || !v.lines.every(isLine)) return null;
    const a = v.attempt;
    const attempt = isObject(a) && typeof a.id === "string" && typeof a.payload === "string" ? { id: a.id, payload: a.payload } : null;
    return { lines: v.lines, scanned: v.scanned === true, attempt };
  } catch {
    // silent-catch: expected: refusal: a list that is not ours to read is no list.
    return null;
  }
}

export function readUnsavedCards(userId: string): UnsavedCards | null {
  try {
    return parseUnsavedCards(window.localStorage.getItem(unsavedCardsKey(userId)));
  } catch {
    // silent-catch: expected: refusal: a store that refuses a read holds nothing.
    return null;
  }
}

function put(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return window.localStorage.getItem(key) === value;
  } catch {
    // silent-catch: expected: refusal: storage is full or blocked, and the caller is told.
    return false;
  }
}

/**
 * Keeps the list. When it does not fit it goes without its scans' photos, and then without the printings nobody chose
 * (a card can have a hundred): such a line comes back with the printing it had as its only choice. False
 * when it is not kept, and then no older list is left in its place.
 */
export function writeUnsavedCards(userId: string, cards: UnsavedCards): boolean {
  const key = unsavedCardsKey(userId);
  const full = JSON.stringify({ v: VERSION, ...cards });
  if (full.length <= MAX_CHARS && put(key, full)) return true;
  const lines = cards.lines.map((l) => (l.scan ? { ...l, scan: { ...l.scan, photo: null } } : l));
  if (put(key, JSON.stringify({ v: VERSION, ...cards, lines }))) return true;
  const chosen = lines.map((l) => (l.printing ? { ...l, choices: [l.printing] } : l));
  if (put(key, JSON.stringify({ v: VERSION, ...cards, lines: chosen }))) return true;
  clearUnsavedCards(userId);
  return false;
}

export function clearUnsavedCards(userId: string): void {
  try {
    window.localStorage.removeItem(unsavedCardsKey(userId));
  } catch {
    // silent-catch: expected: refusal: storage is blocked, so nothing was kept.
  }
}

/** How long a sheet waits for another to let the list go: long enough for one closing in this tab. */
const HOLD_WAIT_MS = 500;

/**
 * Takes the kept list for one open sheet, across this browser's tabs: `onHeld` runs once it is this sheet's. A second
 * tab's sheet, opened while the first is up, never hears it and keeps a list of its own as before, so one list is
 * never on two sheets to be saved twice. A browser too old for Web Locks (Safari before 15.4) cannot tell, and gives it
 * to every sheet. Returns the release; a closed tab releases by itself.
 */
export function holdUnsavedCards(userId: string, onHeld: () => void): () => void {
  let released = false;
  const held = () => {
    if (!released) onHeld();
  };
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!locks) {
    queueMicrotask(held);
    return () => {
      released = true;
    };
  }
  let release = () => {};
  const done = new Promise<void>((resolve) => {
    release = resolve;
  });
  const waiting = new AbortController();
  const timer = setTimeout(() => waiting.abort(), HOLD_WAIT_MS);
  locks
    .request(unsavedCardsKey(userId), { signal: waiting.signal }, () => {
      clearTimeout(timer);
      held();
      return done;
    })
    .catch(() => {
      // silent-catch: expected: refusal: another tab's sheet has the list, or this one closed before it was given.
    });
  return () => {
    released = true;
    clearTimeout(timer);
    release();
    waiting.abort();
  };
}
