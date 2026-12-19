/**
 * What one device gets from the outbox rows waiting for it (plan `2026-10-22-push.md`, D1, handoff G4). Pure: rows, their
 * resolved items, one device and the time in; messages and bookkeeping out.
 *
 * - A device that subscribed AFTER an event never hears of it: such a row is covered without sending.
 * - Inside the device's held hours (21:00 to 09:00 in ITS zone) nothing goes and nothing is covered: the rows wait. Except a kind the
 *   hold does not apply to (`heldKind`: the seat notice), which is sent live at any hour; `held` still says the device is inside its hours.
 * - Each item's hold ends at its morning slot (`slotOf`, Hugh 2026-12-19): 09:00 for what a friend is waiting on, 10:00 for the
 *   week's story, 12:00 for news. Until then its row waits, untouched, even when the device is past 09:00.
 * - From its slot, a row that arrived outside its held hours is sent LIVE (one message per kind and batch) and one that arrived
 *   inside them goes in that slot's morning RELEASE (one per kind). A spare request or a Wizards post is never merged.
 *   Sends go oldest news first, so the newest notification of a tag is the last one the device shows; Wizards posts go last,
 *   lowest rank first, so a rules post lands on top (`postRank`, #3894).
 */
import { heldKind, isHeld, type Slot } from "./hold";
import { validTimeZone } from "../time/zoned";
import { isSaleItem, messagesFor, postRank, RULES_RANK, type PushItem, type PushMessage } from "./message";
import { SALE_PUSH_IGNORES_HOLD } from "./sale";

/** An item the hold does not apply to: a kind exempt from it (the seat notice), or a drop's sale push (Hugh, 2026-11-10) (`SALE_PUSH_IGNORES_HOLD`). `ignoresHold` is a parameter only so a test can pin both arms. */
export const exemptFromHold = (item: PushItem, ignoresHold: boolean = SALE_PUSH_IGNORES_HOLD): boolean =>
  !heldKind(item.kind) || (isSaleItem(item) && ignoresHold);

/**
 * The morning slot a held item goes out in (Hugh, 2026-12-19; audit doc "Push notification timing audit"):
 * - `waiting` (09:00): a friend is waiting on the reader (spare request or offer, trade, spare share), a game to log, what the
 *   reader's own use of the app found (trade match, combo), and a Wizards post that changes the rules (`RULES_RANK`).
 * - `story` (10:00): Card of the week and a set release, so the week's story has the screen to itself. Card of the week goes up
 *   at 08:00 Central, which is 09:00 Eastern: its 10:00 slot holds it there too, so it lands at 10:00 in every zone at or west of
 *   UTC-4 (all of North America but Newfoundland); further east 08:00 Central is already past 10:00 and it goes live.
 * - `news` (12:00): price drops, new sets and precons, and every other Wizards post.
 * A kind the hold does not apply to (seat notice, sale-time push) never reaches here as held.
 */
export function slotOf(item: PushItem): Slot {
  // A sale-time push is due at its hour: were it ever held (`SALE_PUSH_IGNORES_HOLD` off), it must not wait for noon.
  if (isSaleItem(item) || postRank(item) === RULES_RANK) return "waiting";
  switch (item.kind) {
    case "lore":
    case "release":
      return "story";
    case "price-drop":
    case "new-set":
    case "new-precon":
    case "wizards-news":
    case "secret-lair":
    case "commander-decklists":
      return "news";
    default:
      return "waiting";
  }
}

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
  // Inside the held hours only the exempt kinds are planned; the rest wait, untouched. After 09:00 an item whose slot has
  // not come yet (10:00, 12:00) waits the same way.
  const planned = rows.filter((row) => {
    const item = items.get(row.id);
    if (held) return item !== undefined && exemptFromHold(item);
    return item === undefined || exemptFromHold(item) || !isHeld(now, device.timeZone, slotOf(item));
  });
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
    (!exemptFromHold(item) && isHeld(row.createdAt, device.timeZone, slotOf(item)) ? waiting : live).push(item);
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
