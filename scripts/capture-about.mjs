// capture:about — About's screenshot set (discovery R2·4, plan `2026-10-16-discovery-r2-r3.md` decision 4 as amended
// 2026-10-17): the 14 tool crops with each tool's halo box and the tour's seven pictures, in every theme, at
// 390x844 and 2x, as WebP in `public/about/shots/<theme>/<id>.webp`. It writes `src/lib/about/shots.generated.ts`: per
// image its size, and per tool its control's box as fractions of its crop.
//
// THE ACCOUNT: `E2E_AUDIT_USER_EMAIL`, built by `pnpm fixtures:about` first (`scripts/fictional-fixtures.mts`) (its decks, Alex, and the
// cart's four friends with their spares and asks, in a SECOND stage, `pnpm fixtures:about:cart`, run only after every
// other frame, Friends among them, is shot: then `CAPTURE_IDS=p-cart,d-cart,p-friend,d-friend,p-friend-trade,d-friend-trade,tour-requests,tour-wishlist`, the requests picture being Torin's open ask to the player, the wishlist picture and the friend page frames Torin's wishlist). THE SERVER: `next start` of a build whose `.env` names the same scratch branch, started with EVERY
// reader-facing switch on (the registry's, less the plumbing ones and the payments line but for `PAYMENTS_ENABLED` itself;
// the all-decks cart and the Shopping buy tag each have their own; a deck's Stats and Notes tabs are always on, as are friends, Rule 0 and invites) and
// `PAYMENTS_ENABLED` ON, so the page captures show the ?, the pod's `Rule 0 check` row and the invite count line.
// Moments are always live now, so a bubble can appear in a frame (the About sheet retired in About visual PR 6b). The fixture account has decks, so its Home is the dashboard and the
// tour never opens on its own. A PAGE capture missing what those switches draw is refused (`REQUIRED_ON_FRAME`; tool crops and
// tour pictures are not checked), so a server
// started with the old switch set cannot ship a stale set (docs/probes.md, capture:about).
//
// A tool on a deck is found as the landing finds it: the deck opened with `?tool=<id>`, its target is the element the
// landing haloes (`data-target-halo`), measured, then photographed once the halo is down. A tool with a page of its own
// is found by its control on that page (`ROUTE_TOOLS`), which is the control its moment anchors.
//
// THE IDENTITY: every frame shows the fixture's player (`Chandra Nalaar`, `chandra.nalaar@example.com`, a `CN` chip), never the account's own name, address or
// initials (read from Clerk's user and derived as the account control derives them, `scripts/lib/about-identity.mjs`).
// The page's text, labels and initials chip are rewritten just before each photograph (`disguise`), and a frame that
// still carries any of them, or whose account control names another identity, fails rather than ships. Clerk's user is
// not touched.
//
// IT WRITES to the database only what `clearAboutSheet` writes (every About entry marked seen) and `spendEveryMoment`
// (every moment spent, so no hint covers a frame), and puts the row back; `spendEveryPageTour`'s `*_tour_seen_at` and
// `*_stop_seen_at` stamps (not restored: the account is a scratch branch's); the `tracker_games` rows the /play "over"
// frames save, hidden (`hidden_at`) by `hideCaptureGames` before each pass and at the end, never deleted;
// and for `tool-collection-sync` the pending upload a file's preview writes (never confirmed), deleted in a `finally`.
// It refuses any database that is not a scratch branch (`assertScratchBranch`) before its first write.
// The theme is the cookie the picker writes (`the99_theme`), never a preference row.
//
// THE PAGES (About as six visual pages, plan `2026-10-27-about-visual.md`, PR 2): the same run also takes every capture
// the pages draw, at 390x844 (`p-…`) and at 1300x900 (`d-…`), from `scripts/lib/about-page-frames.mjs` (where each is
// taken) and `ABOUT_REGIONS` (which labels it holds), into `public/about/pages/<theme>/<width>/<capture>.webp`, with each
// tool card's desktop crop (`TOOL_REGIONS`) in `…/desktop/tools/<toolId>.webp`, and writes
// `src/lib/about/page-shots.generated.ts`. The tool and tour pictures above, their manifest and `REQUIRED_SHOTS` are written exactly as
// before, in the same run. A page image is written only when its pixels changed against the file on disk (decoded and
// compared, never by bytes), at one WebP quality (`CAPTURE_PAGE_QUALITY`, default 60); the bytes written are printed at
// the end. `CAPTURE_QUALITY_TRIAL=<dir>` also writes the first three captures at q60, q70 and q80 into that directory,
// with their sizes, for the legibility check that picks the quality. `CAPTURE_WIDTHS=phone|desktop` limits the pages
// to one width; `CAPTURE_IDS` takes capture names as well as the tool and tour ids (an id the run does not shoot is ignored).
//
//   PROBE_BASE=http://localhost:3417 pnpm capture:about
//   CAPTURE_THEMES=amonkhet CAPTURE_IDS=tool-top-off,tour-decks pnpm capture:about     (a partial run merges into the set)
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { neon } from "@neondatabase/serverless";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import sharp from "sharp";
import { requireEnv } from "./lib/env.mjs";
import { PAGE } from "./lib/surface.mjs";
import { captureAboutSeen, clearAboutSheet, restoreAboutSeen, hideCaptureGames, spendEveryMoment, spendEveryPageTour } from "./lib/about-clear.mjs";
import { applyPairs, identityLeftovers, identityOf, identityPlan } from "./lib/about-identity.mjs";
import { assertScratchBranch } from "./lib/scratch-branch.mjs";
import { ABOUT_DECK_IDS } from "./lib/fictional-fixture/rng.ts";
import { fixtureFriendId } from "./lib/about-fixture-ids.mjs";
import { ABOUT_REGIONS, TOOL_REGIONS, fromPage } from "./lib/about-locators.mjs";
import { PAGE_FRAMES, PAGE_VIEWPORTS, samePixels, toolCrop, visibleRegion } from "./lib/about-page-frames.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL, CLERK_SECRET_KEY, DATABASE_URL } = requireEnv(["E2E_AUDIT_USER_EMAIL", "CLERK_SECRET_KEY", "DATABASE_URL"]);
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "" || u.pathname !== "/") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback server with a port only (http://localhost:3417)`);
  }
}
const PASSWORD = process.env.E2E_AUDIT_USER_PASSWORD;
if (!EMAIL.includes("+clerk_test") && !PASSWORD) throw new Error("Set E2E_AUDIT_USER_PASSWORD.");
if (!CLERK_SECRET_KEY.startsWith("sk_test_")) throw new Error("refusing: CLERK_SECRET_KEY is not a development instance's");
const sql = neon(DATABASE_URL);
// The capture writes the account's About row (`clearAboutSheet`, `restoreAboutSeen`), and with `collection-sync` a
// pending upload's preview: a scratch branch only, checked by the database's own branch id before any write and before
// the browser is launched. Production, staging and local-dev are refused (`scripts/lib/scratch-branch.mjs`).
{
  const [{ b: branch }] = await sql`select current_setting('neon.branch_id', true) as b`;
  assertScratchBranch(branch, "capture:about");
}

// The themes with captures (`CAPTURED_THEMES` in src/lib/about/captured-themes.ts): add one to both, with its captures.
const ALL_THEMES = ["amonkhet", "kamigawa", "ixalan", "phyrexia", "eldraine", "kaldheim", "edge", "theros", "avishkar", "bloomburrow", "nauctis"];
const THEMES = process.env.CAPTURE_THEMES ? process.env.CAPTURE_THEMES.split(",") : ALL_THEMES;
for (const t of THEMES) if (!ALL_THEMES.includes(t)) throw new Error(`unknown theme ${t}`);
const ONLY = process.env.CAPTURE_IDS ? new Set(process.env.CAPTURE_IDS.split(",")) : null;

const VIEW = { width: 390, height: 844 };
const SCALE = 2;
/** A tool crop and a tour picture: 3:2 at the frame's width. */
const CROP_H = Math.round((VIEW.width * 2) / 3);
/** The budget the test holds (`shots.test.ts`): a too-big image is answered by lowering its quality, never the cap. */
const MAX_BYTES = 90 * 1024;
const START_QUALITY = 75;
const MIN_QUALITY = 30;

const OUT_DIR = new URL("../public/about/shots/", import.meta.url);
const MANIFEST = new URL("../src/lib/about/shots.generated.ts", import.meta.url);

// The pages' captures (PR 2).
const PAGE_OUT_DIR = new URL("../public/about/pages/", import.meta.url);
const PAGE_MANIFEST_FILE = new URL("../src/lib/about/page-shots.generated.ts", import.meta.url);
// q60, measured by the trial on amonkhet (2026-10-27): p-collection 35.0/37.8/45.1KB, p-home-feed 59.0/64.9/78.4KB and
// p-upload 25.0/26.7/31.7KB at q60/q70/q80, and 11px mono text reads cleanly at q60 (2x phone).
const PAGE_QUALITY = Number(process.env.CAPTURE_PAGE_QUALITY ?? 60);
if (!Number.isInteger(PAGE_QUALITY) || PAGE_QUALITY < 30 || PAGE_QUALITY > 95) throw new Error(`CAPTURE_PAGE_QUALITY ${PAGE_QUALITY}: 30 to 95`);
const TRIAL_DIR = process.env.CAPTURE_QUALITY_TRIAL ?? null;
const TRIAL_QUALITIES = [60, 70, 80];
const WIDTHS = process.env.CAPTURE_WIDTHS ? process.env.CAPTURE_WIDTHS.split(",") : ["phone", "desktop"];
for (const w of WIDTHS) if (!PAGE_VIEWPORTS[w]) throw new Error(`unknown width ${w}`);

// ── the account's decks, the fictional fixture's, by role ─────────────────────────────────────────────

async function signIn(page, email, password) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30_000 });
  const failure = await page.evaluate(
    async ([email, password]) => {
      try {
        const signIn = window.Clerk.client.signIn;
        let attempt = email.includes("+clerk_test")
          ? await signIn.create({ identifier: email })
          : await signIn.create({ identifier: email, password });
        if (attempt.status === "needs_first_factor" || attempt.status === "needs_client_trust") {
          const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
          if (!factor?.emailAddressId) return `${email} offers no usable email_code first factor.`;
          await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
          attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
        }
        if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
        await window.Clerk.setActive({ session: attempt.createdSessionId });
        return null;
      } catch (error) {
        return error?.errors?.[0]?.longMessage ?? String(error);
      }
    },
    [email, password ?? ""],
  );
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  return page.evaluate(() => window.Clerk.user.id);
}

async function fixture(userId) {
  // The fixture's decks have deterministic ids (`ABOUT_DECK_IDS`, uuid v5 by role), each re-checked as this account's own.
  const byRoleChecked = async (role) => {
    const [row] = await sql`select id::text from decks where user_id = ${userId} and id = ${ABOUT_DECK_IDS[role]}`;
    if (!row) throw new Error(`no fixture deck for ${role}: run pnpm fixtures:about first`);
    return row.id;
  };
  // A card the account owns that no deck of theirs holds: free, so `/collection?avail=free` lists it and its card
  // details draw Find a deck's door.
  const [free] = await sql`select ci.oracle_id::text from collection_items ci join cards c on c.oracle_id = ci.oracle_id
    where ci.user_id = ${userId} and c.type_line not like '%Land%' and c.image_uri is not null
      and not exists (select 1 from deck_cards dc join decks d on d.id = dc.deck_id where d.user_id = ${userId} and dc.oracle_id = ci.oracle_id)
      and not exists (select 1 from decks d where d.user_id = ${userId} and ci.oracle_id in (d.commander_oracle_id, d.partner_oracle_id))
    group by ci.oracle_id, c.name order by c.name limit 1`;
  if (!free) throw new Error("the account owns no card free of every deck");
  // The account's own collection as an export, row for row: the upload page reads it as a file and draws its choice
  // (Sync among it) with nothing to warn about, since Replace changes nothing and no deck loses a card. Built here and
  // handed to the page from memory, never written to disk.
  const held = await sql`select c.name, ci.quantity, ci.set_code, ci.collector_number, ci.finish, ci.condition, ci.scryfall_id::text
    from collection_items ci join cards c on c.oracle_id = ci.oracle_id where ci.user_id = ${userId}
    order by c.name, ci.set_code, ci.collector_number, ci.finish`;
  if (held.length === 0) throw new Error("the account holds no collection to read as a file");
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [
    "Name,Quantity,Set code,Collector number,Foil,Condition,Scryfall ID",
    ...held.map((r) => [r.name, r.quantity, r.set_code, r.collector_number, r.finish === "nonfoil" ? "normal" : r.finish, r.condition, r.scryfall_id].map(cell).join(",")),
  ].join("\n");
  return {
    collectionCsv: csv,
    under: await byRoleChecked("under"),
    over: await byRoleChecked("over"),
    played: await byRoleChecked("played"),
    // Whole and never analyzed, with no description: the pages' Analyze press and Describe field (PR 2).
    fresh: await byRoleChecked("fresh"),
    versioned: await byRoleChecked("versioned"),
    freeCard: free.oracle_id,
    // The player's seat at the life tracker's held game (`playEntry`): Played, with its commander's art as /play draws it.
    playSeat: await playSeat(userId, await byRoleChecked("played")),
    // Torin, the cart stage's friend, whose wishlist is the friend page tour's picture: null before the cart stage runs.
    wishlistFriend: (await sql`select public_id::text from social_profiles where user_id = ${fixtureFriendId(userId, 2)}`)[0]?.public_id ?? null,
    // Deck ▾'s set for Played (About refresh R2): null when no set prints a card that fits it.
    fitSet: await fitSetFor(await byRoleChecked("played")),
  };
}

/** A frame's path with its fixture names filled in: the cart stage's friend, Deck ▾'s set, and Played. */
function framePath(path, f) {
  return path.replace(":friend", f.wishlistFriend ?? "").replace(":fitSet", f.fitSet ?? "").replace(":played", f.played);
}

/**
 * Deck ▾'s set (About refresh R2, G4): of the sets that print cards Played's commander's EDHREC page names, in its
 * colours and not in it (`loadSetDeckFits`' fit), the one with the most, newest first on a tie. Null when none.
 */
async function fitSetFor(deckId) {
  const [row] = await sql`
    with deck as (select id, commander_oracle_id, partner_oracle_id from decks where id = ${deckId}),
    ci as (
      select array(select distinct x from unnest(c.color_identity || coalesce(p.color_identity, '{}'::text[])) x) as ci
      from deck d join cards c on c.oracle_id = d.commander_oracle_id left join cards p on p.oracle_id = d.partner_oracle_id
    ),
    names as (
      select distinct lower(n #>> '{}') as name from deck d
      join edhrec_cache e on e.commander_oracle_id in (d.commander_oracle_id, d.partner_oracle_id)
      cross join lateral jsonb_path_query(e.payload, '$.container.json_dict.cardlists[*].cardviews[*].name') n
    ),
    fits as (
      select distinct c.oracle_id from cards c, ci
      where (lower(c.name) in (select name from names) or lower(split_part(c.name, ' // ', 1)) in (select name from names))
        and c.color_identity <@ ci.ci and c.type_line not like 'Basic %'
        and not exists (select 1 from deck_cards dc where dc.deck_id = ${deckId} and dc.oracle_id = c.oracle_id)
    )
    select pr.set_code, count(distinct pr.oracle_id)::int n from printings pr
    join fits on fits.oracle_id = pr.oracle_id join sets s on s.code = pr.set_code
    where not s.digital and s.set_type in ('expansion', 'core', 'commander', 'draft_innovation')
    group by pr.set_code, s.released_at order by n desc, s.released_at desc nulls last limit 1`;
  return row?.set_code ?? null;
}

/** Played as /play seats it (`seatsFrom`, the player's own seat): the deck's name and id, its commanders and their art. */
async function playSeat(userId, deckId) {
  const [d] = await sql`select d.name, c.name "commander", c.art_crop_uri "art", p.name "partner", p.art_crop_uri "partnerArt",
      coalesce(p.type_line like '%Background%', false) "background"
    from decks d join cards c on c.oracle_id = d.commander_oracle_id left join cards p on p.oracle_id = d.partner_oracle_id
    where d.id = ${deckId} and d.user_id = ${userId}`;
  if (!d) throw new Error("Played has no commander to seat at the tracker");
  return {
    seat: 1, you: true, name: "You", art: d.art, partnerArt: d.partnerArt ?? null, commander: d.commander,
    partner: d.partner ?? null, partnerIsBackground: d.background, deck: d.name, deckId,
  };
}

// ── the life tracker's held game ───────────────────────────────────────────────────────────────────────────────────
//
// /play keeps its game on the device under the account's marker (`playMarker`, `src/lib/tracker/play-marker.ts`: the
// first 16 hex of sha256("play:" + account id)), in `the99.tracker.play.<marker>` (`src/lib/tracker/storage.ts`). The
// frames write that entry before /play opens rather than driving Who's playing and Setup: the player and three guests
// (guests keep the game on the device and no Rule 0 table opens; the won game's frames still save it, which
// `hideCaptureGames` hides), a game in its second
// round with the turn back on the player, and the same game won. The engine replays the log, so a wrong shape is
// refused by /play (it discards a game whose layout does not fit its seats) and the frame then misses its labels.

const TRACKER_KEY = (userId) => `the99.tracker.play.${createHash("sha256").update(`play:${userId}`).digest("hex").slice(0, 16)}`;
const GUESTS = ["Peter", "Colin", "Max"];
/** A game in its second round: a few hits, poison, commander damage, the monarch, and four End turns back to the player. */
const GAME_LOG = [
  { t: "life", seat: 2, delta: -7 },
  { t: "damage", seat: 3, from: 1, cmdr: 0, delta: 6 },
  { t: "counter", seat: 4, key: "poison", delta: 2 },
  { t: "monarch", seat: 1 },
  { t: "endTurn" },
  { t: "life", seat: 1, delta: -4 },
  { t: "endTurn" },
  { t: "life", seat: 4, delta: -3 },
  { t: "endTurn" },
  { t: "endTurn" },
  { t: "life", seat: 2, delta: -5 },
];
/** The same game won: each guest's life to zero, the last change the one the result's Undo names. */
const OVER_LOG = [...GAME_LOG, { t: "life", seat: 4, delta: -37 }, { t: "life", seat: 2, delta: -28 }, { t: "life", seat: 3, delta: -34 }];

/** The stored entry for `kind` at `width`, or null for `who` (no game held, so Who's playing opens). */
function playEntry(userId, f, kind, width) {
  if (kind === "who") return null;
  const players = [f.playSeat, ...GUESTS.map((name, i) => ({ seat: i + 2, you: false, name, art: null, partnerArt: null, commander: "", partner: null, deck: null, guest: true }))];
  const now = Date.now();
  const game = {
    config: {
      tableId: TRACKER_KEY(userId).slice("the99.tracker.".length),
      startingLife: 40,
      seats: players.map((p) => ({ seat: p.seat, commanders: p.partner && !p.partnerIsBackground ? 2 : 1 })),
      first: 1,
      // One on each side at 390 (the player across the foot), Two and two on the 1300 frame, which /play draws as a tablet.
      layout: width === "phone" ? "phone-4-around" : "tablet-4",
      startedAt: now - 38 * 60_000,
      snapshot: { players, roster: "" },
      turns: true,
    },
    log: kind === "over" ? OVER_LOG : GAME_LOG,
  };
  return JSON.stringify({ v: 1, game, expiresAt: now + 6 * 3_600_000 });
}

/** Sets (or clears) the held game on the device, with What's what marked seen so it does not open over the table. */
async function holdGame(page, key, entry) {
  await page.evaluate(([k, v]) => {
    localStorage.setItem("the99.trackerGuide.seen", "1");
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  }, [key, entry]);
}

// ── the page ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** The page settled: network quiet, fonts in, no loader drawn, a beat for the last paint. */
async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page
    .waitForFunction(() => document.querySelectorAll("[aria-busy='true'], [data-loading='true']").length === 0, null, { timeout: 8_000 })
    .catch(() => {});
  await page.waitForTimeout(600);
}

async function open(page, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await settle(page);
}

/** Presses a tab (or a segment) in the page by its visible label's start, and waits for the page to settle. */
async function pressTab(page, label) {
  const tab = page.locator(`${PAGE} [role='tab']`).filter({ hasText: new RegExp(`^\\s*${label}`) }).first();
  await tab.click();
  await settle(page);
}

/** Scrolls the element `selector` matches to just under the pinned header, so a crop from its top shows the section. */
async function scrollUnderHeader(page, selector) {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return;
    const header = [...document.querySelectorAll("header")].find((h) => ["sticky", "fixed"].includes(getComputedStyle(h).position));
    const top = header ? header.getBoundingClientRect().bottom : 0;
    window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - top - 8, behavior: "instant" });
  }, selector);
  await settle(page);
}

/** Scrolls the page so the deck's tab row sits just under the sticky header: a deck view's frame shows the view. */
async function scrollToTabs(page) {
  await page.evaluate((scope) => {
    const tab = document.querySelector(`${scope} [role='tab'][aria-selected='true']`);
    if (!tab) return;
    const row = tab.closest("[role='tablist']") ?? tab;
    const header = [...document.querySelectorAll("header")].find((h) => ["sticky", "fixed"].includes(getComputedStyle(h).position));
    const top = header ? header.getBoundingClientRect().bottom : 0;
    window.scrollTo({ top: window.scrollY + row.getBoundingClientRect().top - top - 8, behavior: "instant" });
  }, PAGE);
  await page.waitForTimeout(300);
}

const DECK_VIEW_STEPS = {
  "your-deck": async (page) => pressTab(page, "All"),
  shopping: async (page) => pressTab(page, "Shopping"),
  stats: async (page) => pressTab(page, "Stats"),
  notes: async (page) => pressTab(page, "Notes"),
  analysis: async (page) => pressTab(page, "Analysis"),
  tuning: async (page) => pressTab(page, "Tuning"),
  games: async (page) => pressTab(page, "Games"),
  versions: async (page) => pressTab(page, "Versions"),
};

/** The tour's pictures (R3 C5): the top of what opens there, as a 3:2 crop. */
function tourShots(f) {
  return {
    "tour-commanders": { path: "/commanders" },
    "tour-decks": { path: "/decks" },
    "tour-shopping": { path: `/decks/${f.played}`, steps: async (page) => { await pressTab(page, "Shopping"); await scrollToTabs(page); } },
    // The Friends tour's pictures (walkthroughs plan decision 25): each section filled, from its own top.
    // Waiting on you pressed first, whichever tab the box opens on: the picture is a friend's ask (the cart stage's).
    "tour-requests": { path: "/friends", steps: async (page) => pressTab(page, "Waiting on you"), at: `${PAGE} [data-testid='requests-box']` },
    "tour-friends": { path: "/friends", at: `${PAGE} section[aria-labelledby='friends-head']` },
    "tour-pods": { path: "/friends", at: `${PAGE} [data-testid='pods-pane']` },
    // Torin's wishlist, shot with the cart frames (it needs the cart stage). Before that stage there is no Torin to open:
    // the shot is reported missing, once per theme, without loading a page.
    "tour-wishlist": f.wishlistFriend
      // From the wishlist's own head down (the page's only h2), not Torin's header above it.
      ? { path: `/friends/${f.wishlistFriend}/wishlist`, at: `${PAGE} h2` }
      : { unready: "tour-wishlist is Torin's wishlist: run the cart stage (pnpm fixtures:about:cart) first" },
  };
}

/** The deck tools: the deck each lands on (the landing opens the tab, finds the target and haloes it). */
function deckTools(f) {
  return {
    "top-off": f.under,
    "proposed-cuts": f.over,
    "suggested-changes": f.played,
    "mana-balance": f.played,
    "stand-ins": f.played,
    "friend-spares": f.played,
    matchups: f.played,
  };
}

/** The Sync card, pickable. It is drawn the moment a file is picked, before the file is read, with a bar for its figure. */
const SYNC_CHOICE = `${PAGE} [role='radio'][data-choice='sync']:not([aria-disabled='true'])`;
/** The name the Sync preview's file is uploaded under: its pending upload row is found by it and deleted afterwards. */
const UPLOAD_FILENAME = "about-capture-sync.csv";

/**
 * The tools with a page of their own: the page, and the control in it the tool's moment anchors (`useMomentAnchor`),
 * found in the page's own tree (or the card details dialog). Each `find` runs in the page and returns the element.
 */
function routeTools(f) {
  const byText = (scope, tag, text) =>
    `(() => [...document.querySelectorAll(${JSON.stringify(scope)} + " " + ${JSON.stringify(tag)})].find((e) => e.textContent.trim().startsWith(${JSON.stringify(text)})) ?? null)()`;
  /** The first element `selector` matches that is drawn: a control's phone and desktop copies both mount. */
  const drawn = (selector) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.getClientRects().length > 0) ?? null`;
  const allDetails = async (page) => {
    await page.locator("[role='dialog'] button[aria-label='Show all details']").first().click();
    await settle(page);
  };
  return {
    "help-me-choose": { path: "/decks/new", find: byText(PAGE, "a", "Help me choose") },
    precons: { path: "/decks/new", find: drawn(`${PAGE} [data-testid='precon-door'] a`) },
    // Both live under the card details' All details, which is pressed open first.
    "find-a-deck": { path: `/collection?avail=free&card=${f.freeCard}`, steps: allDetails, find: drawn("[role='dialog'] [data-testid='fits-door']") },
    wishlist: { path: `/collection?card=${f.freeCard}`, steps: allDetails, find: drawn("[role='dialog'] [data-testid='card-wishlist'] button") },
    // G14: the Sync choice, which the upload page draws once a file is picked, and which the tool's moment anchors
    // (`UploadChoice`'s sync card). The account's own collection is handed to the file control and read; the choice is
    // never pressed and nothing is confirmed.
    "collection-sync": {
      path: "/collection/replace",
      steps: async (page) => {
        await page.locator(`${PAGE} input[type='file'][aria-label='Upload collection CSV']`).first().setInputFiles({
          name: UPLOAD_FILENAME,
          mimeType: "text/csv",
          buffer: Buffer.from(f.collectionCsv, "utf8"),
        });
        // The comparison is in once the card quotes its figure ("90 → 96 cards"); until then the step is redrawn as
        // the read moves on, so a card measured earlier may be gone by the photograph.
        await page.waitForFunction(
          (sel) => [...document.querySelectorAll(sel)].some((e) => e.getClientRects().length > 0 && /[\d,]+ → [\d,]+/.test(e.textContent)),
          SYNC_CHOICE,
          { timeout: 60_000 },
        );
        await settle(page);
      },
      find: drawn(SYNC_CHOICE),
    },
    lineup: { path: "/decks", find: `(() => { const t = ${byText(PAGE, "[role='tab']", "Decks")}; return t?.closest("span.inline-flex") ?? t?.closest("[role='tablist']") ?? null; })()` },
    friends: { path: "/friends", find: byText(PAGE, "button", "Add a friend") },
  };
}

// ── the identity on the page ───────────────────────────────────────────────────────────────────────────────────────

/**
 * The identity every shot shows in place of the account's (`STAND_IN`: Chandra Nalaar, chandra.nalaar@example.com, CN: the fixture's player): the shots ship
 * publicly. Clerk's user is left alone (other probes sign in as it); the page's copy of it is rewritten just before each
 * photograph, and the reader's social name is the fixture's own (Chandra Nalaar), so the shell and the Friends frames agree. The REAL identity is read once
 * from the signed-in Clerk user and derived as the account control derives it (`identityOf`, held equal to
 * `accountIdentity` by its test), so a full name, its label and its initials chip are replaced as well as the email.
 */
/** Strings no shot may carry beyond the identity itself: the test address's marker and the maintainer's real name (the account's own Clerk name and email local part are added from the signed-in user). */
const EXTRA_FORBIDDEN = ["clerk_test", "Hugh"];
let PLAN = null;

async function disguise(page) {
  if (!PLAN) throw new Error("the account's identity was never read");
  const seen = await page.evaluate((plan) => {
    const swap = (value, pairs) => pairs.reduce((v, [from, to]) => (from ? v.split(from).join(to) : v), value);
    // What the account control says before the rewrite: the identity it was derived from must be the one read.
    const triggers = [...document.querySelectorAll("button[aria-label^='Account:']")].map((b) => b.getAttribute("aria-label"));
    // The account's name is the element a menu or dialog is labelled by (`AccountMenu`'s nameId).
    const labels = new Set(
      [...document.querySelectorAll("[aria-labelledby]")].flatMap((e) => e.getAttribute("aria-labelledby").split(/\s+/)),
    );
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const host = n.parentElement;
      const isName = plan.nameNode && host?.id && labels.has(host.id) && n.nodeValue.trim() === plan.nameNode[0];
      const next = isName ? plan.nameNode[1] : swap(n.nodeValue, plan.text);
      if (next !== n.nodeValue) n.nodeValue = next;
    }
    for (const el of document.querySelectorAll("[aria-label], [title]")) {
      for (const a of ["aria-label", "title"]) {
        const v = el.getAttribute(a);
        if (v) {
          const next = swap(v, plan.label);
          if (next !== v) el.setAttribute(a, next);
        }
      }
    }
    // The initials chip: in the account trigger, and in the account's own panel (the one labelled by its name).
    const standInName = plan.nameNode ? plan.nameNode[1] : null;
    const panels = [...document.querySelectorAll("[aria-labelledby]")].filter((p) =>
      p.getAttribute("aria-labelledby").split(/\s+/).some((id) => document.getElementById(id)?.textContent.trim() === standInName),
    );
    const chips = [
      ...document.querySelectorAll("button[aria-label^='Account:'] span[aria-hidden]"),
      ...panels.flatMap((p) => [...p.querySelectorAll("span[aria-hidden]")]),
    ];
    if (plan.chip) for (const chip of chips) if (chip.textContent.trim() === plan.chip[0]) chip.textContent = plan.chip[1];
    return {
      triggers,
      text: document.body.innerText,
      attrs: [...document.querySelectorAll("[aria-label], [title], [alt]")]
        .map((e) => `${e.getAttribute("aria-label") ?? ""} ${e.getAttribute("title") ?? ""} ${e.getAttribute("alt") ?? ""}`)
        .join(" "),
      chips: chips.map((c) => c.textContent),
    };
  }, PLAN);
  // A trigger an earlier frame of this page already rewrote reads as the stand-in's.
  const rewritten = applyPairs(PLAN.trigger, PLAN.label);
  if (seen.triggers.some((t) => t !== PLAN.trigger && t !== rewritten)) {
    throw new Error("the account control shows an identity other than the one read from Clerk: refusing the frame");
  }
  const left = identityLeftovers(PLAN, seen);
  if (left.length) throw new Error(`the page still shows the account's identity (${left.join(", ")})`);
}

/** The frame, with the identity rewritten first. */
async function shot(page) {
  await disguise(page);
  return page.screenshot();
}

// ── encoding ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** Encodes `png` (cropped to `box` in device pixels when given) under the budget, from quality 75 down. */
async function encode(png, box) {
  for (let quality = START_QUALITY; quality >= MIN_QUALITY; quality -= 5) {
    let img = sharp(png);
    if (box) img = img.extract(box);
    const { data, info } = await img.webp({ quality, effort: 6 }).toBuffer({ resolveWithObject: true });
    if (data.length <= MAX_BYTES) return { data, width: info.width, height: info.height, quality };
  }
  throw new Error(`no quality down to ${MIN_QUALITY} brings the image under ${MAX_BYTES} bytes`);
}

/** A 3:2 crop at the frame's width, centred on `rect`'s middle (CSS px, in the viewport) and kept inside the frame. */
function cropAround(rect) {
  const mid = rect.y + rect.height / 2;
  const top = Math.round(Math.min(Math.max(0, mid - CROP_H / 2), VIEW.height - CROP_H));
  return { top, box: { left: 0, top: top * SCALE, width: VIEW.width * SCALE, height: CROP_H * SCALE } };
}

const round4 = (n) => Math.round(n * 10_000) / 10_000;

function readManifest() {
  try {
    const src = readFileSync(MANIFEST, "utf8");
    return JSON.parse(src.slice(src.indexOf("= ") + 2, src.lastIndexOf(" as const")));
  } catch {
    return {};
  }
}

// Only the tool and tour pictures: an id the run no longer shoots (the Reference's screen frames) does not survive a merge.
function writeManifest(set) {
  const sorted = Object.fromEntries(
    ALL_THEMES.filter((t) => set[t]).map((t) => [t, Object.fromEntries(Object.keys(set[t]).filter((id) => /^(tool|tour)-/.test(id)).sort().map((id) => [id, set[t][id]]))]),
  );
  writeFileSync(
    MANIFEST,
    "// Generated by `pnpm capture:about` (scripts/capture-about.mjs). Do not edit: re-run the capture.\n" +
      "// Per theme, per image: its pixel size, its bytes and the WebP quality it was written at; a tool crop's `halo` is\n" +
      "// its control's box as fractions of the crop (left, top, width, height).\n" +
      `export const SHOTS = ${JSON.stringify(sorted, null, 2)} as const;\n`,
  );
}

// ── the run ────────────────────────────────────────────────────────────────────────────────────────────────────────

const set = readManifest();
const missed = [];
const lowered = [];

async function save(theme, id, png, box, halo) {
  const { data, width, height, quality } = await encode(png, box);
  const dir = new URL(`${theme}/`, OUT_DIR);
  mkdirSync(dir, { recursive: true });
  const file = new URL(`${id}.webp`, dir);
  writeFileSync(file, data);
  set[theme] ??= {};
  set[theme][id] = { width, height, bytes: statSync(file).size, quality, ...(halo ? { halo } : {}) };
  if (quality < START_QUALITY) lowered.push(`${theme}/${id}@${quality}`);
  console.log(`  ${id}  ${width}x${height}  ${(data.length / 1024).toFixed(1)}KB  q${quality}${halo ? `  halo ${halo.join(",")}` : ""}`);
}

const want = (id) => ONLY === null || ONLY.has(id);

/**
 * One image, tried twice: a page that timed out (a cold route's first compile, a busy server) is left on a blank page
 * and tried again before it is reported as not captured.
 */
async function attempt(page, theme, id, run) {
  for (let i = 1; ; i += 1) {
    try {
      await run();
      return;
    } catch (error) {
      if (i < 2) {
        await page.goto("about:blank").catch(() => {});
        continue;
      }
      missed.push(`${theme}/${id}: ${String(error).split("\n")[0]}`);
      return;
    }
  }
}

/**
 * What the server's switch set must draw on a page capture before it is photographed: the ? on every capture shot from
 * the top (always on), the pod's `Rule 0 check` row on /friends (always on;
 * the invite count line draws only with friend links off, so it is not required), and the lead
 * story on the feed Home. A set captured without them is refused rather than shipped.
 */
const REQUIRED_ON_FRAME = {
  "*": [["[data-help-button]:visible", "the ?"]],
  friends: [
    ["[data-testid='pod-rule-zero']", "the pod's Rule 0 check row"],
  ],
  // The feed Home (the feed always on, the fixture's one unseen price drop): the lead story.
  "home-feed": [["[data-feed-lead]", "the lead story (the fixture account's feed kinds on and one unseen item)"]],
};

/**
 * An element's box and what the photograph shows of it (`visibleRegion`): the fixed or sticky chrome drawn over the page
 * (a tab bar, an add dock, a sticky header) is read off the page as occluders, less any that hold the element or that it
 * holds. Null when the element draws no box.
 */
async function regionOf(el, view) {
  const m = await el
    .evaluate((e) => {
      const b = e.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) return null;
      const area = innerWidth * innerHeight;
      const occ = [];
      for (const o of document.querySelectorAll("body *")) {
        const cs = getComputedStyle(o);
        if (cs.position !== "fixed" && cs.position !== "sticky") continue;
        if (o.contains(e) || e.contains(o) || cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0") continue;
        const r = o.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || r.width * r.height > 0.6 * area) continue;
        occ.push({ x: r.left, y: r.top, width: r.width, height: r.height });
      }
      return { rect: { x: b.left, y: b.top, width: b.width, height: b.height }, occ };
    })
    .catch(() => null);
  return m ? { ...m, v: visibleRegion(m.rect, view, m.occ) } : null;
}

/**
 * True when some match of `selector` is SHOWN on the frame (390x844 unless `view` says): enough of it on the frame and
 * clear of the chrome drawn over it (`visibleRegion`), never a sliver at the edge or behind the tab bar.
 */
async function inFrame(page, selector, view = VIEW) {
  for (const el of await page.locator(selector).all()) {
    const r = await regionOf(el, view);
    if (r?.v.ok) return true;
  }
  return false;
}

/**
 * Scrolls the page the least that brings the first drawn `selector` in `<main>` fully above the bottom chrome, `gap`
 * CSS px clear of it. A region bracketed near the foot of a desktop frame needs about 20px: drawn at 340px wide, its
 * bracket (4px out) must stay 3px inside the picture after rounding.
 */
async function revealBottom(page, selector, gap = 12) {
  const found = await page.evaluate(
    ([scope, sel, gap]) => {
      const el = [...document.querySelectorAll(`${scope} ${sel}`)].find((e) => e.getClientRects().length > 0);
      if (!el) return false;
      const vh = innerHeight;
      // The chrome pinned to the frame's foot (the phone's tab bar, a dock): its top is the frame's usable bottom.
      let floor = vh;
      for (const o of document.querySelectorAll("body *")) {
        const cs = getComputedStyle(o);
        if (cs.position !== "fixed" && cs.position !== "sticky") continue;
        const r = o.getBoundingClientRect();
        if (r.height > 0 && r.width > 0 && r.bottom >= vh - 2 && r.top > vh / 2 && !o.contains(el)) floor = Math.min(floor, r.top);
      }
      const over = el.getBoundingClientRect().bottom + gap - floor;
      if (over > 0) window.scrollTo({ top: window.scrollY + over, behavior: "instant" });
      return true;
    },
    [PAGE, selector, gap],
  );
  if (!found) throw new Error(`the frame's reveal target ${selector} is not drawn`);
  await page.waitForTimeout(300);
}

/** A Home visit moves `feed_seen_at`, and a lead story needs an unseen item (menu and Home PR 8): null is never seen. */
let feedSeenBefore;
async function rearmFeed() {
  if (!USER_ID) return;
  // The account's own value, read once before the first write and put back in the `finally` below.
  if (feedSeenBefore === undefined) {
    const [row] = await sql`select feed_seen_at from user_prefs where user_id = ${USER_ID}`;
    feedSeenBefore = row ? { at: row.feed_seen_at } : null;
  }
  await sql`update user_prefs set feed_seen_at = null where user_id = ${USER_ID} and feed_kinds <> '{}'::jsonb`;
}

/** Puts back what `rearmFeed` nulled: a no-op when no frame rearmed, or the account had no prefs row. */
async function restoreFeedSeen() {
  if (!USER_ID || !feedSeenBefore) return;
  await sql`update user_prefs set feed_seen_at = ${feedSeenBefore.at} where user_id = ${USER_ID}`;
}

async function shoot(page, theme, f) {
  for (const [id, s] of Object.entries(tourShots(f))) {
    if (!want(id)) continue;
    if (s.unready) { missed.push(`${theme}/${id}: ${s.unready}`); continue; }
    await attempt(page, theme, id, async () => {
      await open(page, s.path);
      if (s.steps) await s.steps(page);
      if (s.at) await scrollUnderHeader(page, s.at);
      // From the top of the page's own content (or the section `at` names) down: not the shell's chrome above it.
      const top = await page.evaluate((scope) => {
        const el = document.querySelector(scope);
        if (!el) throw new Error(`nothing matches ${scope}`);
        return Math.max(0, el.getBoundingClientRect().top);
      }, s.at ?? PAGE);
      const { box } = cropAround({ y: top + CROP_H / 2, height: 0 });
      await save(theme, id, await shot(page), box, null);
    });
  }
  for (const [tool, deckId] of Object.entries(deckTools(f))) {
    const id = `tool-${tool}`;
    if (!want(id)) continue;
    await attempt(page, theme, id, async () => {
      await page.goto(`${BASE}/decks/${deckId}?tool=${tool}`, { waitUntil: "domcontentloaded" });
      // The drawn halo: a target whose phone and desktop copies both mount haloes each, and the hidden copy has no box.
      const handle = await page
        .waitForFunction(() => [...document.querySelectorAll("[data-target-halo]")].find((e) => e.getClientRects().length > 0) ?? null, null, { timeout: 15_000 })
        .catch(() => null);
      const found = handle?.asElement();
      if (!found) throw new Error("the landing haloed nothing drawn: the deck draws no target for it");
      // The halo is the card's to draw: photographed once the landing's 2.4s halo is down.
      await page.waitForFunction(() => document.querySelector("[data-target-halo]") === null, null, { timeout: 8_000 });
      await settle(page);
      // A target whose card redraws once the landing is done (Suggested changes' tile) leaves the haloed element
      // detached: the card the tool's crop names stands in for it.
      const live = (await found.evaluate((e) => e.isConnected && e.getClientRects().length > 0))
        ? found
        : TOOL_REGIONS[tool] && (await page.locator(TOOL_REGIONS[tool].locator).first().elementHandle({ timeout: 5_000 }).catch(() => null));
      if (!live) throw new Error("the haloed control left the page and its card is not drawn");
      await shootTool(page, theme, id, live);
    });
  }
  for (const [tool, s] of Object.entries(routeTools(f))) {
    const id = `tool-${tool}`;
    if (!want(id)) continue;
    await attempt(page, theme, id, async () => {
      await open(page, s.path);
      if (s.steps) await s.steps(page);
      const handle = await page.waitForFunction(s.find, null, { timeout: 10_000 }).catch(() => null);
      const el = handle?.asElement();
      if (!el) throw new Error("its control is not drawn on the page");
      await el.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
      await settle(page);
      await shootTool(page, theme, id, el);
    });
  }
}

async function shootTool(page, theme, id, el) {
  const r = await el.evaluate((e) => {
    const b = e.getBoundingClientRect();
    return { x: b.left, y: b.top, width: b.width, height: b.height };
  });
  if (r.width === 0 || r.height === 0) throw new Error("its control has no box");
  const { top, box } = cropAround(r);
  const clamp = (n) => Math.min(1, Math.max(0, n));
  const x0 = clamp(r.x / VIEW.width), x1 = clamp((r.x + r.width) / VIEW.width);
  const y0 = clamp((r.y - top) / CROP_H), y1 = clamp((r.y + r.height - top) / CROP_H);
  await save(theme, id, await shot(page), box, [round4(x0), round4(y0), round4(x1 - x0), round4(y1 - y0)]);
}

// ── the pages' captures (About as six visual pages, PR 2) ──────────────────────────────────────────────────────────

function readPageManifest() {
  const MARK = "PAGE_MANIFEST: PageManifest = ";
  try {
    const src = readFileSync(PAGE_MANIFEST_FILE, "utf8");
    const m = JSON.parse(src.slice(src.indexOf(MARK) + MARK.length, src.lastIndexOf(";")));
    return { shots: m.shots ?? {}, tools: m.tools ?? {} };
  } catch {
    return { shots: {}, tools: {} };
  }
}

const sortKeys = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));

function writePageManifest(m) {
  const shots = {};
  const tools = {};
  for (const t of ALL_THEMES) {
    if (m.shots[t]) {
      shots[t] = {};
      // A capture or crop no longer framed (one dropped from the boards) leaves the manifest with its frame.
      for (const w of Object.keys(PAGE_VIEWPORTS)) {
        const kept = Object.entries(m.shots[t][w] ?? {}).filter(([c]) => PAGE_FRAMES[c]?.width === w);
        if (kept.length) shots[t][w] = sortKeys(Object.fromEntries(kept));
      }
    }
    if (m.tools[t]) tools[t] = sortKeys(Object.fromEntries(Object.entries(m.tools[t]).filter(([k]) => TOOL_REGIONS[k])));
  }
  writeFileSync(
    PAGE_MANIFEST_FILE,
    "// Generated by `pnpm capture:about` (scripts/capture-about.mjs). Do not edit: re-run the capture.\n" +
      "// Per theme, per width, per capture: its pixel size, bytes and WebP quality, and each label region's and tool's box as\n" +
      "// fractions of it (left, top, width, height); per theme, each tool's desktop crop and its control's box within the crop.\n" +
      'import type { PageManifest } from "./page-shots";\n\n' +
      `export const PAGE_MANIFEST: PageManifest = ${JSON.stringify({ shots, tools }, null, 2)};\n`,
  );
}

const pageSet = readPageManifest();
let pageWritten = 0;
let pageBytesWritten = 0;
let pageKept = 0;
let trials = 0;

/** A picture decoded to raw pixels, or null when there is none (or it cannot be read). */
async function decoded(input) {
  try {
    const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height, channels: info.channels };
  } catch {
    return null;
  }
}

/** `png` (cropped to `box` in device pixels when given) as WebP at `quality`. */
async function encodeAt(png, box, quality) {
  let img = sharp(png);
  if (box) img = img.extract(box);
  const { data, info } = await img.webp({ quality, effort: 6 }).toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/**
 * Writes `data` to `file` only when its pixels differ from the picture already there (d9's weight rule): an unchanged
 * screen leaves the file, and the repository, as they were. Returns the file's bytes and whether it was written.
 */
async function writeIfChanged(file, data) {
  if (existsSync(file) && samePixels(await decoded(fileURLToPath(file)), await decoded(data))) {
    pageKept += 1;
    return { written: false, bytes: statSync(file).size };
  }
  mkdirSync(new URL("./", file), { recursive: true });
  writeFileSync(file, data);
  pageWritten += 1;
  pageBytesWritten += data.length;
  return { written: true, bytes: data.length };
}

/** The first match of `locator` that is drawn (a box with area), with what the frame shows of it; null when none is. */
async function firstDrawn(page, locator, view) {
  const scope = fromPage(locator) ? page : page.locator(PAGE);
  for (const el of (await scope.locator(locator).all()).slice(0, 25)) {
    const r = await regionOf(el, view);
    if (r) return r;
  }
  return null;
}

/** Why a region is not labelled: nothing drawn, or too little of it shown. */
const notShown = (r) => (r ? `only ${Math.round(r.v.share * 100)}% of it is shown on the frame (a sliver, or behind chrome)` : "its locator draws nothing on the frame");

/**
 * `r` clipped to the frame, as fractions of it; null when nothing of it is on the frame. Its foot is held a 32nd of the
 * frame's width above the frame's foot (12px on a phone, 31px on a desktop): the About page draws a capture as narrow as
 * 258px (phone) or 340px (desktop), and a region that runs to the foot, like a bottom sheet, rounds its bracket past
 * the picture's edge there (`pins.test.ts`).
 */
function fractionOf(r, view) {
  const foot = view.height - Math.ceil(view.width / 32);
  const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y);
  const x1 = Math.min(view.width, r.x + r.width), y1 = Math.min(foot, r.y + r.height);
  if (x1 <= x0 || y1 <= y0) return null;
  return [round4(x0 / view.width), round4(y0 / view.height), round4((x1 - x0) / view.width), round4((y1 - y0) / view.height)];
}

/** Scrolls the page so the first drawn `selector` in `<main>` sits just under the sticky header. */
async function scrollToElement(page, selector) {
  const found = await page.evaluate(
    ([scope, sel]) => {
      const el = [...document.querySelectorAll(`${scope} ${sel}`)].find((e) => e.getClientRects().length > 0);
      if (!el) return false;
      const header = [...document.querySelectorAll("header")].find(
        (h) => ["sticky", "fixed"].includes(getComputedStyle(h).position) && h.getBoundingClientRect().height > 0,
      );
      const top = header ? header.getBoundingClientRect().bottom : 0;
      window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - top - 8, behavior: "instant" });
      return true;
    },
    [PAGE, selector],
  );
  if (!found) throw new Error(`the frame's scroll target ${selector} is not drawn`);
  await page.waitForTimeout(300);
  // Chrome that sticks to the frame's top once scrolled (a deck's compact head, the deck's tab strip under it) is only
  // stuck AFTER the scroll: read it then, and back off so the target's top edge clears it by a few px (p-deck-top's
  // to-do card). Stacked chrome counts as one floor: a sticky whose top sits on the floor so far raises it (the tab
  // strip under the header, 2026-12-21). Backing off can bring a hide-on-scroll header back, so it reads again, at most
  // three times.
  for (let pass = 0; pass < 3; pass++) {
    const moved = await page.evaluate(
      ([scope, sel]) => {
        const el = [...document.querySelectorAll(`${scope} ${sel}`)].find((e) => e.getClientRects().length > 0);
        if (!el) return false;
        const chrome = [];
        for (const o of document.querySelectorAll("body *")) {
          const cs = getComputedStyle(o);
          if (cs.position !== "fixed" && cs.position !== "sticky") continue;
          if (o.contains(el) || el.contains(o)) continue;
          const r = o.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.bottom < innerHeight / 3) chrome.push(r);
        }
        chrome.sort((a, b) => a.top - b.top);
        let floor = 0;
        for (const r of chrome) if (r.top <= floor + 2) floor = Math.max(floor, r.bottom);
        const short = floor + 10 - el.getBoundingClientRect().top;
        if (short <= 0) return false;
        window.scrollTo({ top: window.scrollY - short, behavior: "instant" });
        return true;
      },
      [PAGE, selector],
    );
    await page.waitForTimeout(200);
    if (!moved) break;
  }
}

/** Opens a fixture deck's view, as the pages' deck captures do. */
async function deckView(page, view) {
  if (view !== "your-deck" && view !== "analysis" && view !== "tuning" && view !== "games" && view !== "versions") await pressTab(page, "Your deck");
  await DECK_VIEW_STEPS[view](page);
}

/** What the switch set must draw on a page frame: the ? on a frame shot from the top, and each surface's own rows. */
async function requirePage(page, capture, frame, view) {
  const keys = [];
  // The tracker is full screen (no ? in its frame) and a pressed frame draws a sheet or a menu over the page.
  if (!frame.deck && !frame.scroll && !frame.reveal && !frame.play && !frame.press) keys.push("*");
  // The phone's head frame (p-friends-head) is the top of /friends, above the pod: the frame that reveals the pod checks it.
  if (frame.path === "/friends" && (frame.width === "desktop" || frame.reveal)) keys.push("friends");
  if (frame.rearm) keys.push("home-feed");
  for (const key of keys) {
    for (const [selector, what] of REQUIRED_ON_FRAME[key] ?? []) {
      if (!(await inFrame(page, selector, view))) throw new Error(`${capture} does not show ${what}`);
    }
  }
}

const wantPage = (capture, frame) =>
  WIDTHS.includes(frame.width) && (ONLY === null || ONLY.has(capture));

async function savePage(theme, width, capture, png, regions, tools) {
  const { data, width: w, height: h } = await encodeAt(png, null, PAGE_QUALITY);
  if (TRIAL_DIR && trials < 3) {
    trials += 1;
    mkdirSync(TRIAL_DIR, { recursive: true });
    for (const q of TRIAL_QUALITIES) {
      const t = await encodeAt(png, null, q);
      writeFileSync(`${TRIAL_DIR}/${theme}-${width}-${capture}-q${q}.webp`, t.data);
      console.log(`  trial ${width}/${capture} q${q}: ${(t.data.length / 1024).toFixed(1)}KB`);
    }
  }
  const prev = pageSet.shots[theme]?.[width]?.[capture];
  const { written, bytes } = await writeIfChanged(new URL(`${theme}/${width}/${capture}.webp`, PAGE_OUT_DIR), data);
  pageSet.shots[theme] ??= {};
  pageSet.shots[theme][width] ??= {};
  pageSet.shots[theme][width][capture] = { w, h, bytes, quality: written ? PAGE_QUALITY : (prev?.quality ?? PAGE_QUALITY), regions, tools };
  console.log(`  ${width}/${capture}  ${w}x${h}  ${(bytes / 1024).toFixed(1)}KB${written ? "" : "  (unchanged)"}  ${Object.keys(regions).length} regions`);
}

async function saveToolCrop(theme, tool, capture, png, rect, view) {
  const c = toolCrop(rect, view);
  const s = view.scale;
  const left = Math.round(c.left * s), top = Math.round(c.top * s);
  const box = {
    left,
    top,
    width: Math.min(Math.round(c.width * s), Math.round(view.width * s) - left),
    height: Math.min(Math.round(c.height * s), Math.round(view.height * s) - top),
  };
  const { data, width: w, height: h } = await encodeAt(png, box, PAGE_QUALITY);
  const prev = pageSet.tools[theme]?.[tool];
  const { written, bytes } = await writeIfChanged(new URL(`${theme}/desktop/tools/${tool}.webp`, PAGE_OUT_DIR), data);
  pageSet.tools[theme] ??= {};
  pageSet.tools[theme][tool] = {
    capture,
    w,
    h,
    bytes,
    quality: written ? PAGE_QUALITY : (prev?.quality ?? PAGE_QUALITY),
    halo: c.halo.map(round4),
  };
  console.log(`  desktop/tools/${tool}  ${w}x${h}  ${(bytes / 1024).toFixed(1)}KB${written ? "" : "  (unchanged)"}`);
}

/** Every page capture of `width` this run takes, each label region on it measured the moment it is shot. */
async function shootPages(page, theme, width, f) {
  const view = PAGE_VIEWPORTS[width];
  for (const [capture, frame] of Object.entries(PAGE_FRAMES)) {
    if (frame.width !== width || !wantPage(capture, frame)) continue;
    await attempt(page, theme, `${width}/${capture}`, async () => {
      if (frame.rearm) await rearmFeed();
      if (frame.path?.includes(":friend") && !f.wishlistFriend) throw new Error(`${capture} is Torin's page: run the cart stage (pnpm fixtures:about:cart) first`);
      if (frame.play) {
        // The page is on the app's origin (the context opened at /), so its storage is the one /play reads.
        if (!page.url().startsWith(BASE)) await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
        await holdGame(page, TRACKER_KEY(USER_ID), playEntry(USER_ID, f, frame.play, width));
      }
      if (frame.path?.includes(":fitSet") && !f.fitSet) throw new Error(`${capture} needs a set with cards for Played (Deck ▾): its commander's EDHREC page names none the fixture's catalog prints`);
      await open(page, frame.path ? framePath(frame.path, f) : `/decks/${f[frame.deck]}`);
      if (frame.deck) await deckView(page, frame.view);
      // Pressing a view's tab scrolls it into view: a deck frame with no scroll of its own is the deck's head, unscrolled.
      if (frame.deck && !frame.scroll && !frame.reveal) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.waitForTimeout(300);
      }
      if (frame.scroll === "tabs") await scrollToTabs(page);
      else if (frame.scroll) await scrollToElement(page, frame.scroll);
      if (frame.reveal) await revealBottom(page, frame.reveal, frame.revealGap);
      if (frame.inline) {
        await page.locator(frame.inline).first().evaluate((el) => el.scrollIntoView({ inline: "center", block: "nearest" }));
        await page.waitForTimeout(300);
      }
      if (frame.fill) await page.locator(frame.fill.at).first().fill(frame.fill.text);
      if (frame.press) {
        // A press waits for its control: the setup's row is busy until the commander's strategies are read.
        for (const press of [frame.press].flat()) {
          await page.locator(press).first().click();
          await settle(page);
        }
      }
      if (frame.bring) {
        await page.locator(frame.bring).first().evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
        await settle(page);
      }
      // A scroll slides a row under the pointer where the last press left it, and the desktop's hover card then covers it.
      if (!frame.press) await page.mouse.move(view.width - 4, 2);
      await settle(page);
      await requirePage(page, capture, frame, view);
      const png = await shot(page);
      const regions = {};
      for (const [region, r] of Object.entries(ABOUT_REGIONS)) {
        const at = r[width];
        if (!at || at.capture !== capture) continue;
        const got = await firstDrawn(page, at.locator, view);
        const b = got?.v.ok ? fractionOf(got.v.box, view) : null;
        if (b) regions[region] = b;
        else missed.push(`${theme}/${width}/${capture}#${region}: ${notShown(got)}`);
      }
      const tools = {};
      const crops = [];
      if (width === "desktop") {
        for (const [tool, t] of Object.entries(TOOL_REGIONS)) {
          if (t.capture !== capture) continue;
          const r = await firstDrawn(page, t.locator, view);
          const b = r?.v.ok ? fractionOf(r.v.box, view) : null;
          if (!b) {
            missed.push(`${theme}/desktop/tools/${tool} on ${capture}: ${notShown(r)}`);
            continue;
          }
          tools[tool] = b;
          crops.push([tool, r.v.box]);
        }
      }
      await savePage(theme, width, capture, png, regions, tools);
      for (const [tool, rect] of crops) await saveToolCrop(theme, tool, capture, png, rect, view);
    });
  }
  // The held game goes with the frames that wrote it: nothing after them reads a tracker on this device.
  if (page.url().startsWith(BASE)) await holdGame(page, TRACKER_KEY(USER_ID), null).catch(() => {});
}

await clerkSetup();
const browser = await chromium.launch();
let about = null;
let USER_ID = null;
try {
  const signInPage = await browser.newPage();
  const userId = await signIn(signInPage, EMAIL, PASSWORD);
  USER_ID = userId;
  // The account's own identity, read once from Clerk's user (never printed), as the account control derives it.
  const source = await signInPage.evaluate(() => {
    const u = window.Clerk.user;
    return { firstName: u.firstName, lastName: u.lastName, fullName: u.fullName, email: u.primaryEmailAddress?.emailAddress ?? null };
  });
  PLAN = identityPlan(identityOf(source), [EMAIL, EMAIL.split("@")[0], ...EXTRA_FORBIDDEN]);
  const storage = await signInPage.context().storageState();
  await signInPage.close();
  about = await captureAboutSeen(userId, sql);
  const f = await fixture(userId);
  /** A signed-in page in `theme` at `view` (the 390 set's, or a page width's). */
  const themedPage = async (theme, view) => {
    const context = await browser.newContext({
      viewport: { width: view.width, height: view.height },
      deviceScaleFactor: view.scale,
      isMobile: view.isMobile,
      hasTouch: view.isMobile,
      reducedMotion: "reduce",
      storageState: storage,
    });
    const { hostname } = new URL(BASE);
    await context.addCookies([{ name: "the99_theme", value: theme, domain: hostname, path: "/" }]);
    const page = await context.newPage();
    // Headless Chromium reports notification permission as `denied`, never `default`, so the push device row would read
    // Blocked. The settings frame is Design's Not on yet (handoff A2), so `Notification.permission` is STAGED as `default`,
    // the contact sheet's `notificationPermission` (push-settings inventory). Nothing presses the push box.
    await page.addInitScript(() => {
      if ("Notification" in window) Object.defineProperty(Notification, "permission", { get: () => "default", configurable: true });
    });
    await setupClerkTestingToken({ page });
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    return { context, page };
  };
  for (const theme of THEMES) {
    console.log(`\n── ${theme}`);
    const { context, page } = await themedPage(theme, { ...VIEW, scale: SCALE, isMobile: true });
    await clearAboutSheet(page, userId);
    await spendEveryMoment(userId);
    await spendEveryPageTour(userId);
    await hideCaptureGames(userId);
    try {
      await shoot(page, theme, f);
      // The pages' 390 captures share the 390 set's page: the same viewport and scale.
      if (WIDTHS.includes("phone")) await shootPages(page, theme, "phone", f);
    } finally {
      await context.close();
    }
    if (WIDTHS.includes("desktop")) {
      // The phone pass's /play "over" frames saved games; hide them again so desktop Home draws no "Game to log" card.
      await hideCaptureGames(userId);
      const desk = await themedPage(theme, PAGE_VIEWPORTS.desktop);
      try {
        await shootPages(desk.page, theme, "desktop", f);
      } finally {
        await desk.context.close();
      }
    }
    writeManifest(set);
    writePageManifest(pageSet);
  }
  // The last theme's /play frames saved games too: hide them, so the fixture account's Home is left as the capture found it.
  await hideCaptureGames(userId);
} finally {
  try {
    if (about) await restoreAboutSeen(about, sql);
    await restoreFeedSeen();
    // The Sync preview's pending upload: never confirmed, so nothing else holds it.
    if (USER_ID) {
      await sql`delete from csv_uploads where user_id = ${USER_ID} and filename = ${UPLOAD_FILENAME} and confirmed_at is null`;
    }
  } finally {
    await browser.close();
  }
}

const all = Object.values(set).flatMap((t) => Object.values(t));
const total = all.reduce((n, e) => n + e.bytes, 0);
const max = all.reduce((n, e) => Math.max(n, e.bytes), 0);
console.log(`\n${all.length} images · ${(total / 1024 / 1024).toFixed(2)}MB in all · largest ${(max / 1024).toFixed(1)}KB`);
if (lowered.length) console.log(`quality lowered: ${lowered.join(", ")}`);
console.log(
  `pages: ${pageWritten} images written (${(pageBytesWritten / 1024 / 1024).toFixed(2)}MB), ${pageKept} unchanged and left as they were, at q${PAGE_QUALITY}`,
);
if (missed.length) {
  console.log(`\nNOT CAPTURED (${missed.length}):\n  ${missed.join("\n  ")}`);
  process.exit(1);
}
