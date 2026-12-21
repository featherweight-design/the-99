// Clears About's announcements for a probe, so nothing About draws can corrupt what the probe measures (R6 audit E5):
// once the one-time sheet, now Home's banner lines (About visual PR 6b).
//
// ADDITIVE, and deliberately so. Every probe already raises `user_prefs.about_version_seen`
// for the account it signs in as, some with a capture-and-restore of their own, and that
// write is what keeps the proxy from drawing the sheet for every entry WITHOUT a switch.
//
// Since entries follow their features' switches (Hugh, 2026-09-25), the version is no
// longer enough on its own: an entry tied to a switch is seen by its ID, so a switch that is
// on in the server a probe runs against would still put a card over the page. So this is
// the ONE place a probe marks switched entries seen. It adds every legacy id and unit key the About pages name to
// `about_seen_ids`, all of them rather than only the visible ones, because a probe cannot
// read the server's switches. That write is the guarantee now. The cookie below is only the
// proxy's fast path, and only while no switch is on: the proxy keys its cookie to the switched
// entries it draws, which a probe cannot know, so with one on the cookie never matches and the
// proxy reads the row instead, finding every entry seen. A card already drawn on the current
// document is pressed away with Later.
//
// A probe that puts the account's About row back afterwards does it with `captureAboutSeen`
// before its first write and `restoreAboutSeen` in its `finally`. Both columns, always: this
// module writes `about_seen_ids`, so a restore of the version alone leaves the ids it added
// behind and the fixture account changed. A probe that captures nothing leaves the row raised,
// which is what its `about_version_seen` write already says about the account.
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { requireEnv } from "./env.mjs";

/**
 * The database every About write here goes to: `.env`'s `DATABASE_URL`, the one each probe's own branch guard checks.
 * A walk whose dev server should read a scratch branch points the worktree's `.env` at it, never `.env.local`, or the
 * server and this write disagree (2026-10-28: a walk wrote local-dev's About row while its server read a scratch
 * branch). The branch written is printed before the first write, so a mismatch shows. Opened once per run.
 */
let shared = null;
export function aboutSql() {
  shared ??= neon(requireEnv(["DATABASE_URL"]).DATABASE_URL);
  return shared;
}

let announced = false;
/** Prints the Neon branch the shared connection writes on, once, before its first write. A caller passing its own
 *  connection already named where it writes. */
async function announce(sql) {
  if (sql !== shared || announced) return;
  announced = true;
  const [row] = await sql`select current_setting('neon.branch_id', true) as branch`;
  console.log(`about-clear: the About row is written on ${row?.branch || "an unnamed database"} (.env DATABASE_URL)`);
}

const VERSION_FILE = new URL("../../src/lib/copy/about.version.json", import.meta.url);

const PAGES_FILE = new URL("../../src/lib/copy/about-pages.ts", import.meta.url);

/**
 * Every legacy entry id the About pages' units name (`legacy: [...]`, variants `entry@SWITCH` included), read from their
 * source, first seen first. These are the only seen ids the pages' rule reads besides a unit's own key (`unitSeen` in
 * `src/lib/about/pages-visible.ts`), so a reader holding all of them at the current floor is told nothing by it. A probe
 * is plain JS and cannot import the TypeScript copy; `about-clear.test.mts` asserts this equals what `ABOUT_SECTIONS` and
 * `ABOUT_RULES` name, so a unit written in a form this misses fails a test rather than a probe run.
 */
export function legacyIds(source = readFileSync(PAGES_FILE, "utf8")) {
  const ids = [...source.matchAll(/^\s+legacy: \[([^\]]*)\],?$/gm)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((q) => q[1]));
  return [...new Set(ids)];
}

/** The positive switches a unit's `sentences` block names (a `!SWITCH` sentence is never announced). */
const sentenceSwitches = (chunk) => {
  const block = /\bsentences: \{([\s\S]*?)\n\s*\},/.exec(chunk)?.[1] ?? "";
  return [...new Set([...block.matchAll(/"([A-Z][A-Z0-9_]*)"/g)].map((m) => m[1]))];
};

/**
 * Every unit's own seen key, and each switched sentence's (`<key>@<SWITCH>`), read from the pages' source: a label's
 * `region`, a rule's `rule/<id>`. A unit with no legacy entry that is switched (a new feature's line, as the cart's
 * Decks, views, Ask and buy were at version 16) is seen by these keys alone, never by the floor or a legacy id
 * (`unitSeen` in `src/lib/about/pages-visible.ts`), so without them a probe's Home still drew its launch line.
 * `about-clear.test.mts` asserts this equals what the TypeScript pages name.
 */
export function unitKeys(source = readFileSync(PAGES_FILE, "utf8")) {
  const rulesAt = source.indexOf("export const ABOUT_RULES");
  const labels = source.slice(0, rulesAt).split(/(?=^\s+region: ")/m).slice(1);
  const rules = source.slice(rulesAt).split(/(?=^  "?[a-z][a-z-]*"?: \{$)/m).slice(1);
  const keyed = [
    ...labels.map((chunk) => [/region: "([^"]+)"/.exec(chunk)[1], chunk]),
    ...rules.map((chunk) => [`rule/${/^  "?([a-z][a-z-]*)"?: \{$/m.exec(chunk)[1]}`, chunk]),
  ];
  return [...new Set(keyed.flatMap(([key, chunk]) => [key, ...sentenceSwitches(chunk).map((sw) => `${key}@${sw}`)]))];
}

/**
 * Marks the account as having seen everything: the version floor raised to the current version
 * (never lowered), and every legacy id and unit key the pages name added to the seen ids as a union. Both halves,
 * because a probe may call this before writing any row of its own, and a row holding the ids at version 0
 * would still leave every unit WITHOUT a switch unseen.
 */
export async function markEveryEntrySeen(
  userId,
  sql = aboutSql(),
  version = JSON.parse(readFileSync(VERSION_FILE, "utf8")).version,
) {
  const ids = [...new Set([...legacyIds(), ...unitKeys()])];
  await announce(sql);
  await sql`insert into user_prefs (user_id, about_version_seen, about_seen_ids) values (${userId}, ${version}, ${ids})
    on conflict (user_id) do update set
      about_version_seen = greatest(user_prefs.about_version_seen, ${version}),
      about_seen_ids = array(select distinct unnest(user_prefs.about_seen_ids || ${ids}::text[]) order by 1)`;
}

const MOMENTS_FILE = new URL("../../src/lib/moments/registry.ts", import.meta.url);

/** Every moment id the registry names (`MOMENTS`), read from its source: a probe is plain JS and cannot import it. */
export function momentIds(source = readFileSync(MOMENTS_FILE, "utf8")) {
  return [...source.matchAll(/^\s+\{ id: "([a-z-]+)", m: "M\d+"/gm)].map((m) => m[1]);
}

/**
 * Marks every moment spent, so no moment's hint sits over a frame a capture photographs. Moments are always live, so a
 * fresh scratch branch draws them on the first page each tool's control is on (2026-12-21: Suggested changes' hint
 * covered the Shopping view). Not part of `clearAboutSheet`: probes that test moments rely on them unspent. A caller
 * puts the row back with `captureAboutSeen` / `restoreAboutSeen`, which carry `moments_spent`.
 */
export async function spendEveryMoment(userId, sql = aboutSql()) {
  const ids = momentIds();
  await announce(sql);
  await sql`insert into user_prefs (user_id, moments_spent) values (${userId}, ${ids})
    on conflict (user_id) do update set
      moments_spent = array(select distinct unnest(user_prefs.moments_spent || ${ids}::text[]) order by 1)`;
}

/**
 * Hides the account's unlogged tracker games, the way the Home row's own dismiss does (`hidden_at`). The capture's
 * /play frames save a game each theme, and Home's "Games to log" row then pushes the feed's lead story out of the
 * phone frame. The fixture seeds no tracker games, so every row hidden here is one an earlier capture saved.
 */
export async function hideCaptureGames(userId, sql = aboutSql()) {
  await announce(sql);
  await sql`update tracker_games tg set hidden_at = now()
    where tg.user_id = ${userId} and tg.hidden_at is null
      and not exists (select 1 from deck_games dg where dg.user_id = tg.user_id and dg.tracker_game_id = tg.id)`;
}

/**
 * Marks every page tour and catch-up stop spent (`user_prefs.*_tour_seen_at`, `*_stop_seen_at`; `PAGE_TOUR_COLUMN` in
 * `src/lib/discovery/page-tours.ts`), so no tour card opens over a frame a capture photographs: a fresh scratch branch
 * opens each page's tour on its first visit (2026-12-21: the Collection tour covered the Tokens chip). Only stamps a
 * null column, as the tour's own spend does. Not restored: the fixture account is a scratch branch's.
 */
export async function spendEveryPageTour(userId, sql = aboutSql()) {
  await announce(sql);
  await sql`insert into user_prefs (user_id) values (${userId}) on conflict (user_id) do nothing`;
  await sql`update user_prefs set
      collection_tour_seen_at = coalesce(collection_tour_seen_at, now()),
      deck_tour_seen_at = coalesce(deck_tour_seen_at, now()),
      friends_tour_seen_at = coalesce(friends_tour_seen_at, now()),
      friend_page_tour_seen_at = coalesce(friend_page_tour_seen_at, now()),
      commanders_tour_seen_at = coalesce(commanders_tour_seen_at, now()),
      pods_stop_seen_at = coalesce(pods_stop_seen_at, now()),
      friend_decks_stop_seen_at = coalesce(friend_decks_stop_seen_at, now()),
      friend_spares_stop_seen_at = coalesce(friend_spares_stop_seen_at, now()),
      collection_update_stop_seen_at = coalesce(collection_update_stop_seen_at, now())
    where user_id = ${userId}`;
}

/**
 * Marks every entry seen, so no About launch line sits on Home's banner over what a probe measures. The one-time sheet
 * and the gate's redirect it once followed back retired with About visual PR 6b; the name stays for its many callers.
 * `page` is unused now and kept so no caller changes. A reader holding every legacy id at the current floor is told
 * nothing by the pages' rule either (`pages-visible.test.ts`).
 */
export async function clearAboutSheet(page, userId) {
  await markEveryEntrySeen(userId);
}

/**
 * The account's About row as it stands, for `restoreAboutSeen` to put back: both columns, or
 * `existed: false` when there is no row. Taken BEFORE the probe's first write to it.
 */
export async function captureAboutSeen(userId, sql = aboutSql()) {
  const [row] = await sql`select about_version_seen, about_seen_ids, moments_spent from user_prefs where user_id = ${userId}`;
  return row
    ? { userId, existed: true, version: row.about_version_seen, ids: row.about_seen_ids, spent: row.moments_spent }
    : { userId, existed: false, version: null, ids: null, spent: null };
}

/**
 * Puts back exactly what `captureAboutSeen` read: the About columns and the moments already spent
 * (moments are always live, so a page a run opens can spend one) as they were, or no row at all
 * when there was none.
 */
export async function restoreAboutSeen(capture, sql = aboutSql()) {
  await announce(sql);
  if (!capture.existed) {
    await sql`delete from user_prefs where user_id = ${capture.userId}`;
    return;
  }
  // An upsert, not an update: a probe may delete the row part-way through a run, and the row it
  // captured has to come back either way.
  await sql`insert into user_prefs (user_id, about_version_seen, about_seen_ids, moments_spent)
      values (${capture.userId}, ${capture.version}, ${capture.ids}, ${capture.spent})
    on conflict (user_id) do update set about_version_seen = ${capture.version}, about_seen_ids = ${capture.ids}, moments_spent = ${capture.spent}`;
}
