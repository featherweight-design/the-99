/**
 * What one device gets from the outbox rows waiting for it (plan `2026-10-22-push.md`, D1, handoff G4). Pure: rows, their
 * resolved items, one device and the time in; messages and bookkeeping out.
 *
 * - A device that subscribed AFTER an event never hears of it: such a row is covered without sending.
 * - Inside the device's held hours (21:00 to 09:00 in ITS zone) nothing goes and nothing is covered: the rows wait. Except a kind the
 *   hold does not apply to (`heldKind`: the seat notice), which is sent live at any hour; `held` still says the device is inside its hours.
 * - Outside them, rows that arrived while the device was NOT held are sent LIVE (one message per kind and batch) and rows that
 *   arrived during the held hours are sent as the morning RELEASE (one per kind). A spare request or a Wizards post is never merged.
 *   Sends go oldest news first, so the newest notification of a tag is the last one the device shows; Wizards posts go last,
 *   lowest rank first, so a rules post lands on top (`postRank`, #3894).
 */
import { heldKind, isHeld } from "./hold";
import { validTimeZone } from "../time/zoned";
import { isSaleItem, messagesFor, postRank, type PushItem, type PushMessage } from "./message";
import { SALE_PUSH_IGNORES_HOLD } from "./sale";

/** An item the hold does not apply to: a kind exempt from it (the seat notice), or a drop's sale push (Hugh, 2026-11-10) (`SALE_PUSH_IGNORES_HOLD`). `ignoresHold` is a parameter only so a test can pin both arms. */
export const exemptFromHold = (item: PushItem, ignoresHold: boolean = SALE_PUSH_IGNORES_HOLD): boolean =>
  !heldKind(item.kind) || (isSaleItem(item) && ignoresHold);

export type OutboxRow = { id: string; itemKey: string; createdAt: Date };
export type Device = { id: string; createdAt: Date; timeZone: string };

export type DevicePlan = {
  /** What to send, each with the rows it stands for. */
  sends: { message: PushMessage; rowIds: string[] }[];
  /** Rows this device is done with once every send above succeeds (the sent ones, and those older than the device). */
  covered: string[];
  /** The device is inside its held hours: only a kind exempt from the hold is sent, and only its rows are covered. */
  held: boolean;
};

export function planDevice(rows: readonly OutboxRow[], items: ReadonlyMap<string, PushItem>, device: Device, now: Date): DevicePlan {
  const held = isHeld(now, device.timeZone);
  // Inside the held hours only the exempt kinds are planned; the rest wait, untouched.
  const planned = held ? rows.filter((row) => { const item = items.get(row.id); return item !== undefined && exemptFromHold(item); }) : rows;
  if (held && planned.length === 0) return { sends: [], covered: [], held: true };
  const covered: string[] = [];
  const live: PushItem[] = [];
  const waiting: PushItem[] = [];
  const rowOf = new Map<string, OutboxRow>();
  const itemOf = new Map<string, PushItem>();
  for (const row of planned) {
    // An event from before this device existed is not its news.
    if (row.createdAt < device.createdAt) { covered.push(row.id); continue; }
    const item = items.get(row.id);
    if (!item) continue;
    rowOf.set(item.key, row);
    itemOf.set(item.key, item);
    (!exemptFromHold(item) && isHeld(row.createdAt, device.timeZone) ? waiting : live).push(item);
  }
  // A drop's words are in the device's own zone; the default `UTC` is a device that never said, so it reads the store's.
  const zone = device.timeZone !== "UTC" && validTimeZone(device.timeZone) ? device.timeZone : null;
  const grouped = [...messagesFor(live, "live", { zone, now }), ...messagesFor(waiting, "release", { zone, now })].map((message) => {
    const rowsOf = message.keys.flatMap((k) => (rowOf.get(k) ? [rowOf.get(k)!] : []));
    // A post is never collapsed (`collapse`), so its message stands for one item: that item's rank.
    const first = message.keys[0] === undefined ? undefined : itemOf.get(message.keys[0]);
    const rank = first === undefined ? null : postRank(first);
    return { message, rowIds: rowsOf.map((r) => r.id), newest: Math.max(...rowsOf.map((r) => r.createdAt.getTime())), rank };
  });
  // In the order the news happened, oldest first: messages of one tag replace each other on the device in the order they
  // arrive, so the newest must come last, whether it is the morning's release or a daytime push. Wizards posts go after
  // everything else, lowest rank first (`postRank`, #3894), so a rules post is the newest notification and sits on top of the
  // shade; posts of one rank keep the order they happened in. Best effort: the push service does not promise to deliver in order.
  const byTime = (a: { newest: number }, b: { newest: number }) => a.newest - b.newest;
  const others = grouped.filter((g) => g.rank === null).sort(byTime);
  const posts = grouped.filter((g) => g.rank !== null).sort((a, b) => a.rank! - b.rank! || byTime(a, b));
  const sends = [...others, ...posts].map(({ message, rowIds }) => ({ message, rowIds }));
  for (const s of sends) covered.push(...s.rowIds);
  return { sends, covered, held };
}
