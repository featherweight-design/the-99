/**
 * The guests seated at a friends table, kept on the setter's device only (D10 addendum, G4): a guest is not on The 99,
 * so the server never hears of them and the table's read never includes them. One key per table id, holding the names
 * in seating order and the instant they stop being kept, which is the table's own 6 am close. Reads and writes never
 * throw: storage can be absent, full or blocked, and then the table simply has no guests on this device.
 */

const PREFIX = "the99.tableGuests.";

export type TableGuest = { key: string; name: string };
type Stored = { v: 1; guests: readonly TableGuest[]; expiresAt: number };

const keyOf = (tableId: string) => PREFIX + tableId;

function store(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // silent-catch: expected: refusal: storage blocked; the table has no guests on this device.
    return null;
  }
}

/** The table's guests on this device, while kept; an expired or unreadable entry reads as none and is removed. */
export function readTableGuests(tableId: string, now = Date.now()): TableGuest[] {
  const s = store();
  if (!s) return [];
  try {
    const raw = s.getItem(keyOf(tableId));
    if (raw === null) return [];
    const v = JSON.parse(raw) as Partial<Stored> | null;
    if (!v || v.v !== 1 || typeof v.expiresAt !== "number" || v.expiresAt <= now || !Array.isArray(v.guests)) {
      s.removeItem(keyOf(tableId));
      return [];
    }
    return [...v.guests].filter((g): g is TableGuest => typeof g?.key === "string" && typeof g.name === "string");
  } catch {
    // silent-catch: expected: refusal: unreadable storage or a corrupt entry reads as no guests.
    return [];
  }
}

/** Fired on the window after a write, so a table already drawn re-reads its guests (a reseat keeps the table id). */
export const TABLE_GUESTS_EVENT = "the99:table-guests";

/** Keep the table's guests until `expiresAt`; none removes the entry. */
export function writeTableGuests(tableId: string, guests: readonly TableGuest[], expiresAt: number): void {
  const s = store();
  if (!s) return;
  try {
    if (guests.length === 0) s.removeItem(keyOf(tableId));
    else s.setItem(keyOf(tableId), JSON.stringify({ v: 1, guests, expiresAt } satisfies Stored));
  } catch {
    // silent-catch: expected: refusal: storage full or blocked; the guests are simply not kept.
  }
  window.dispatchEvent(new Event(TABLE_GUESTS_EVENT));
}
