/**
 * The tracker's device storage: one key per table, holding the game (config plus log) and the instant it stops being
 * kept. That instant is the table's own close (`expires_at`, the 6 am a table's logging ends), so a running or finished
 * game survives a reload or the app sleeping for exactly as long as the table can still log it, and no longer. Reads
 * and writes never throw: storage can be absent, full or blocked, and then the game simply is not kept.
 */
import { isOver, replay, type Game } from "./engine";

const PREFIX = "the99.tracker.";
const VERSION = 1;
/** The What's what guide's seen flag. Its own key, outside `PREFIX`, so `sweepGames` never reads it as a game. */
const GUIDE_KEY = "the99.trackerGuide.seen";
/** Whether this device tracks turns (setup's Turns row). Its own key, outside `PREFIX`, so `sweepGames` never reads it as a game. */
const TURNS_KEY = "the99.trackerTurns";

type Stored = { v: typeof VERSION; game: Game; expiresAt: number };

const keyOf = (tableId: string) => PREFIX + tableId;

function parse(raw: string | null, tableId: string): Stored | null {
  if (raw === null) return null;
  try {
    const v = JSON.parse(raw) as Partial<Stored> | null;
    const g = v?.game;
    if (!v || v.v !== VERSION || typeof v.expiresAt !== "number") return null;
    if (!g || g.config?.tableId !== tableId || !Array.isArray(g.config.seats) || !Array.isArray(g.log)) return null;
    return v as Stored;
  } catch {
    return null;
  }
}

/**
 * The table id of a game started from /play (entry addendum): no Rule 0 table, so the id is the account's marker, a
 * one-way hash of the account the server computes. A shared device keeps each account's held game under its own key,
 * and an account never loads another's: the key it reads is its own.
 */
export const playTableId = (marker: string) => `play.${marker}`;

/** The account's held /play game on this device, while it is kept (until its 6 am). */
export function heldGame(storage: Pick<Storage, "getItem" | "removeItem">, marker: string, now: number) {
  return loadKept(storage, playTableId(marker), now);
}

/** The game kept for a table, or null when none is kept, it is unreadable, or its table has closed for logging. */
export function loadGame(storage: Pick<Storage, "getItem" | "removeItem">, tableId: string, now: number): Game | null {
  return loadKept(storage, tableId, now)?.game ?? null;
}

/** `loadGame` with the instant it stops being kept, so a discard's Undo can put it back exactly (`saveGame`). */
export function loadKept(storage: Pick<Storage, "getItem" | "removeItem">, tableId: string, now: number): { game: Game; expiresAt: number } | null {
  try {
    const kept = parse(storage.getItem(keyOf(tableId)), tableId);
    if (kept && kept.expiresAt > now) return { game: kept.game, expiresAt: kept.expiresAt };
    storage.removeItem(keyOf(tableId));
  } catch {
    /* storage unavailable */
  }
  return null;
}

export function saveGame(storage: Pick<Storage, "setItem">, game: Game, expiresAt: number): void {
  try {
    storage.setItem(keyOf(game.config.tableId), JSON.stringify({ v: VERSION, game, expiresAt } satisfies Stored));
  } catch {
    /* storage unavailable or full */
  }
}

export function discardGame(storage: Pick<Storage, "removeItem">, tableId: string): void {
  try {
    storage.removeItem(keyOf(tableId));
  } catch {
    /* storage unavailable */
  }
}

/**
 * The game this device holds for the account: its own /play game, else a Rule 0 friends table's, which lives under that
 * table (D10 G7). `tableId` says which, so Resume opens the right play. A game still being played comes before a finished
 * one, which its own key keeps until 6 am: an earlier game of the night never hides the one running now.
 */
export function heldAnyGame(storage: Pick<Storage, "getItem" | "removeItem" | "key" | "length">, marker: string, now: number) {
  const own = playTableId(marker);
  const ids = [own];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      // A `play.` key is some account's /play game, never a table's: another account's is not this one's to show.
      const id = k?.startsWith(PREFIX) ? k.slice(PREFIX.length) : null;
      if (id && !id.startsWith("play.")) ids.push(id);
    }
  } catch {
    /* storage unavailable */
  }
  const kept = ids.flatMap((tableId) => {
    const held = loadKept(storage, tableId, now);
    return held?.game.config.snapshot ? [{ tableId, own: tableId === own, ...held }] : [];
  });
  return kept.find((k) => !isOver(replay(k.game))) ?? kept[0] ?? null;
}

/** Clears every kept game whose table has closed or whose entry is unreadable, so old nights do not pile up. */
export function sweepGames(storage: Pick<Storage, "getItem" | "removeItem" | "key" | "length">, now: number): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k?.startsWith(PREFIX)) keys.push(k);
    }
    for (const k of keys) {
      const kept = parse(storage.getItem(k), k.slice(PREFIX.length));
      if (!kept || kept.expiresAt <= now) storage.removeItem(k);
    }
  } catch {
    /* storage unavailable */
  }
}

/** Whether this device has shown the What's what guide. Storage that cannot be read counts as not seen, so the guide shows each visit. */
export function guideSeen(storage: Pick<Storage, "getItem">): boolean {
  try {
    return storage.getItem(GUIDE_KEY) !== null;
  } catch {
    return false;
  }
}

export function markGuideSeen(storage: Pick<Storage, "setItem">): void {
  try {
    storage.setItem(GUIDE_KEY, "1");
  } catch {
    /* storage unavailable */
  }
}

/** Whether setup starts with turns tracked. On unless this device last chose Off; storage that cannot be read counts as on. */
export function turnsTracked(storage: Pick<Storage, "getItem">): boolean {
  try {
    return storage.getItem(TURNS_KEY) !== "off";
  } catch {
    return true;
  }
}

export function rememberTurns(storage: Pick<Storage, "setItem">, on: boolean): void {
  try {
    storage.setItem(TURNS_KEY, on ? "on" : "off");
  } catch {
    /* storage unavailable: the choice lasts this setup only */
  }
}
