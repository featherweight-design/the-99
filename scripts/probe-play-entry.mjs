// probe:play-entry — /play, the life tracker with no Rule 0 table (life tracker entry addendum, B1), pressed in a real
// browser at 390x844 and 1300x820. It asserts what the Seats and Play boards draw and what the flow does:
//   - /play opens Who's playing with the viewer seated alone, Next held and "Seat one more player." under the tiles;
//   - the guest row opens a name field and moves focus into it; Seat them with no name seats nobody;
//   - a typed name, seated with Seat them (and another with Enter), becomes an initials tile tagged guest, the field
//     clears and keeps focus, and Next lets go;
//   - six seated is the limit: the guest row stands down;
//   - pressing a guest tile unseats them, and a guest seated after that never takes another guest's place;
//   - the decks step gives a guest No deck; Done opens setup with a Players row that names everyone, and Change goes
//     back to the sheet with the same seats;
//   - Start opens the board, and a reload opens the held game, not the sheet. The game is kept under `play.<marker>`
//     in the tracker's prefix, a key that names no account, and a guest's name never leaves the browser (no request
//     body carries it).
// That walk writes nothing to the database but the player's own tracker game when one ends (4.6 PR 1), its log and its hide (PR 3: the Game to log card on Home), so it runs on a scratch branch: the game lives in the browser. Local dev server only. It opens /play as
// Track a game on `PLAY_DECK_ID` (one of the signed-in account's decks) does, so the viewer's seat has a deck to log to.
// The entry walk (#3564, #3565, #3567), also browser-only, then checks:
//   - the viewer's tile draws the signature card (or initials) from Track a game and Home's Start alike, never a deck's
//     art (#3566), and Home's Start seats the viewer with no deck;
//   - closing the sheet returns Track a game to the deck's Games tab, and Home's Start to Home;
//   - an ended game with no Log is done: a reload keeps its result, and Home's Start opens Who's playing;
//   - an ended game with Log keeps its result on Home's Start until Log is pressed, and then Start opens Who's playing.
// The friends walk (B2) then seats Peter, a seeded friend with no decks, beside a guest: a refused table keeps the sheet
// open with Rule 0's error, the result saves to the friends table without the guest, and no request body carries the
// guest's name. It WRITES (Peter, the friendship, a table and its result), so it needs `PLAY_FRIENDS_BRANCH`, a scratch
// branch made from local-dev that the worktree's env file and the dev server both point at; without it those checks
// fail as not run. Before that, it opens Home's Start (no deck on your seat), seats Peter and checks the decks step
// holds Next, with "Pick your deck to play with friends.", until your seat has a deck (fork B), and that neither a
// guests-only table nor a viewer with no decks (their decks parked for the check, then put back) is held.
//
//   PLAY_FRIENDS_BRANCH=br-... PROBE_BASE=http://localhost:3392 node scripts/probe-play-entry.mjs
// Optional: PROBE_SHOTS=<dir> to keep a photograph of each width.
import { execFileSync } from "node:child_process";
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL"]);
if (!EMAIL.includes("+clerk_test")) throw new Error("Use a +clerk_test account (see the local-auth note).");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("This probe runs against a local dev server only.");
const SHOTS = process.env.PROBE_SHOTS;
const FRIENDS_BRANCH = process.env.PLAY_FRIENDS_BRANCH;
const { PLAY_DECK_ID: DECK } = requireEnv(["PLAY_DECK_ID"]);
const WIDTHS = [
  { label: 390, viewport: { width: 390, height: 844 } },
  { label: 1300, viewport: { width: 1300, height: 820 } },
];
const GUESTS = ["Sam Reyes", "Ada", "Bo", "Cy", "Di"];
// A guest's name as a whole word: "Di" inside a stack frame or a Clerk token is not a guest. The dev server's own
// overlay endpoints (`/__nextjs_*`) post its stack frames and exist only under `pnpm dev`, so they are not counted.
const carries = (b, names) => names.filter((g) => new RegExp(`(?<![A-Za-z0-9])${g}(?![A-Za-z0-9])`).test(b));
const counted = (url) => !new URL(url).pathname.startsWith("/__nextjs");

let failures = 0;
function report(label, ok, detail = "") {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
  return ok;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60_000 });
  const failure = await page.evaluate(async (email) => {
    try {
      const signIn = window.Clerk.client.signIn;
      let attempt = await signIn.create({ identifier: email });
      const factor = attempt.supportedFirstFactors?.find((f) => f.strategy === "email_code");
      if (!factor?.emailAddressId) return `${email} offers no email_code first factor.`;
      await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factor.emailAddressId });
      attempt = await signIn.attemptFirstFactor({ strategy: "email_code", code: "424242" });
      if (attempt.status !== "complete") return `sign-in status: ${attempt.status}`;
      await window.Clerk.setActive({ session: attempt.createdSessionId });
      return null;
    } catch (error) {
      return error?.errors?.[0]?.longMessage ?? String(error);
    }
  }, EMAIL).catch((error) => {
    // setActive can navigate the page before evaluate returns; the reload below checks the session either way.
    if (/Execution context was destroyed/.test(String(error?.message))) return null;
    throw error;
  });
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
  // Signing in reloads the page; wait it out (waitForFunction survives the navigation) so the walk's first
  // evaluate never races it.
  await page.waitForFunction(() => window.Clerk?.loaded && window.Clerk.user, null, { timeout: 60_000 });
  await page.waitForLoadState("load");
}

const disabled = async (loc) => (await loc.getAttribute("aria-disabled")) === "true";

async function walk(browser, width) {
  const context = await browser.newContext({ viewport: width.viewport });
  const page = await context.newPage();
  const L = (s) => `${width.label}: ${s}`;
  // Every request body the page sends, to show no guest's name reaches the server.
  const bodies = [];
  page.on("request", (r) => {
    const b = r.postData();
    if (b && counted(r.url())) bodies.push({ url: r.url(), b });
  });
  try {
    await signIn(page);
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE}/play?deck=${DECK}`, { waitUntil: "domcontentloaded", timeout: 180_000 });
    const tiles = page.getByTestId("who-tiles");
    await tiles.waitFor({ timeout: 60_000 });

    const next = page.getByTestId("who-next");
    report(L("the sheet opens with the viewer seated alone and Next held"), (await disabled(next)) && (await page.getByRole("status").filter({ hasText: "Seat one more player." }).count()) === 1);

    await page.getByTestId("who-guest-open").click();
    const field = page.getByTestId("who-guest-name");
    await field.waitFor();
    await page.waitForTimeout(100);
    report(L("the guest row opens a name field with focus in it"), await field.evaluate((el) => el === document.activeElement));

    const seat = page.getByTestId("who-guest-seat");
    // Held, Seat them takes no pointer; Enter in the empty field submits the form, which must seat nobody.
    await field.press("Enter");
    report(L("Seat them with no name seats nobody"), (await page.getByTestId("who-guest-tile").count()) === 0 && (await disabled(seat)));

    await field.fill(GUESTS[0]);
    await seat.click();
    const guestTiles = page.getByTestId("who-guest-tile");
    await guestTiles.first().waitFor({ timeout: 5_000 }).catch(() => {});
    const first = guestTiles.first();
    const firstText = (await guestTiles.count()) ? await first.innerText() : "";
    report(L("Seat them makes an initials tile tagged guest"), (await guestTiles.count()) === 1 && /\bSR\b/.test(firstText) && /guest/.test(firstText), firstText.replace(/\s+/g, " "));
    report(L("the field clears and keeps focus"), (await field.inputValue()) === "" && (await field.evaluate((el) => el === document.activeElement)));
    report(L("Next lets go at two seated"), !(await disabled(next)));

    await field.fill(GUESTS[1]);
    await field.press("Enter");
    report(L("Enter seats a guest too"), (await guestTiles.count()) === 2);

    // Unseat Ada, seat Bo: Bo is a third, separate guest (no key reused).
    await guestTiles.nth(1).click();
    await field.fill(GUESTS[2]);
    await field.press("Enter");
    const names = await guestTiles.allInnerTexts();
    report(L("a guest unseats on a press, and the next one seated stands apart"), names.length === 2 && names.some((t) => /\bSR\b/.test(t)) && names.some((t) => /\bB\b|\bBO\b/i.test(t)), names.map((t) => t.replace(/\s+/g, " ")).join(" | "));

    for (const g of GUESTS.slice(3)) {
      await field.fill(g);
      await field.press("Enter");
    }
    // Ed is the sixth seat: the table is full, so the field goes and the row stands down.
    await field.fill("Ed");
    await field.press("Enter");
    const open = page.getByTestId("who-guest-open");
    report(L("six seated: the guest row stands down, its field gone"), (await guestTiles.count()) === 5 && (await field.count()) === 0 && (await open.count()) === 1 && (await disabled(open)), `guests ${await guestTiles.count()}`);

    // Back to four: unseat two, so the board stays small.
    await guestTiles.nth(4).click();
    await guestTiles.nth(3).click();
    await next.click();
    const decks = page.getByTestId("who-decks");
    await decks.waitFor();
    const deckText = await decks.innerText();
    // #3566's check in the entry walk proves the fix only when this deck has art to draw: the viewer's row comes first.
    const rowArt = await decks.locator("img").first().getAttribute("src", { timeout: 5_000 }).catch(() => null);
    report(L("PLAY_DECK_ID's deck draws art on the viewer's deck row (precondition for #3566)"), rowArt !== null, rowArt ? "art" : "none: pick a deck with commander art");
    report(L("the decks step gives a guest No deck"), /guests have no deck/.test(deckText), deckText.replace(/\s+/g, " ").slice(0, 120));

    await page.getByTestId("who-done").click();
    const players = page.getByTestId("setup-players");
    await players.waitFor({ timeout: 10_000 });
    const playersText = await players.innerText();
    report(L("setup draws the Players row with Change"), /Players/.test(playersText) && /Change/.test(playersText));
    const sr = await players.locator(".sr-only").innerText();
    report(L("the Players row names everyone, guests tagged"), /you/.test(sr) && /Sam Reyes \(guest\)/.test(sr), sr);

    await page.getByTestId("setup-players-change").click();
    await tiles.waitFor();
    report(L("Change goes back to the sheet with the same seats"), (await guestTiles.count()) === 3);
    await next.click();
    await page.getByTestId("who-done").click();
    await players.waitFor();

    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.locator("[data-testid='panel-name']").first().waitFor({ timeout: 15_000 });
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("the99.tracker.")));
    report(L("the game is held under play.<marker> in the tracker prefix"), keys.length === 1 && /^the99\.tracker\.play\.[0-9a-f]{16}$/.test(keys[0]), keys.join(","));

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-testid='panel-name']").first().waitFor({ timeout: 30_000 }).catch(() => {});
    report(L("a reload opens the held game, not the sheet"), (await page.locator("[data-testid='panel-name']").count()) > 0 && (await tiles.count()) === 0);

    const leaked = bodies.filter(({ b }) => carries(b, GUESTS).length > 0);
    report(L("no request body carries a guest's name"), leaked.length === 0, `${leaked.length} of ${bodies.length}${leaked.map(({ url, b }) => ` ${new URL(url).pathname}:${carries(b, GUESTS).join("+")}`).join("")}`);
    report(L("the board with guests is marked off PostHog's autocapture"), (await page.locator("[data-testid='play-board'].ph-no-capture").count()) === 1);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-entry-${width.label}.png` });

    // Log this game (B1b): end the game as taps would (every guest to 0, appended to the held log), then press the
    // result's Log this game. The viewer's seat starts on the deck Track a game named, so the link is live.
    const ended = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("the99.tracker.play."));
      const held = key ? JSON.parse(localStorage.getItem(key) ?? "null") : null;
      const guests = held?.game?.config?.snapshot?.players?.filter((p) => p.guest) ?? [];
      for (const g of guests) held.game.log.push({ t: "life", seat: g.seat, delta: -40 });
      if (key && guests.length) localStorage.setItem(key, JSON.stringify(held));
      return guests.length;
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    const result = page.getByTestId("tracker-result");
    await result.waitFor({ timeout: 30_000 });
    const log = result.getByTestId("result-log");
    const href = (await log.getAttribute("href")) ?? "";
    report(L("the result's Log this game carries the player count and a win"), ended === 3 && /^\/decks\/[^/?]+\?tab=games&players=4&result=win(&tracked=\d+)?$/.test(href), href);
    await log.click();
    await page.waitForURL(/\/decks\//, { timeout: 60_000 });
    const resultGroup = page.locator("[role='radiogroup'][aria-labelledby='game-result-label']");
    await resultGroup.first().waitFor({ timeout: 60_000 });
    const won = await resultGroup.first().locator("[aria-checked='true']").innerText();
    const pod = await page.locator("[role='radiogroup'][aria-labelledby='game-pod-label']").first().locator("[aria-checked='true']").innerText();
    report(L("the Games tab opens the log form with the win and four players filled in"), /^(won|win)\b/i.test(won.trim()) && pod.trim() === "4", `${won} / ${pod}`);
    await page.waitForFunction(() => !/[?&](players|result)=/.test(location.search), null, { timeout: 5_000 }).catch(() => {});
    const search = await page.evaluate(() => location.search);
    report(L("the fill leaves the address, so a reload opens the tab plain"), !/[?&](players|result)=/.test(search) && /tab=games/.test(search), search);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-entry-log-${width.label}.png` });
  } catch (error) {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-entry-stopped-${width.label}.png` }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

// Seeds Peter (`seed-play-friends.mts`) once, on the scratch branch the dev server runs on, for the signed-in account.
let seeded = false;
function seedFriend(userId) {
  if (seeded) return;
  execFileSync("pnpm", ["-s", "tsx", "scripts/seed-play-friends.mts", FRIENDS_BRANCH, userId], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  seeded = true;
}

// Fork B's zero-deck case: `park` moves the viewer's decks off the account (scratch branch only, checked by the seed),
// `unpark` moves them back.
function viewerDecks(userId, mode) {
  execFileSync("pnpm", ["-s", "tsx", "scripts/seed-play-friends.mts", FRIENDS_BRANCH, userId, mode], {
    stdio: ["ignore", "pipe", "inherit"],
  });
}

// The friends walk (B2): Peter, a friend with no decks, and a guest seated at /play. Done sets a friends table; a refused
// set keeps the sheet open with Rule 0's error; the result saves to that table without the guest, and no request body
// carries the guest's name. WRITES through the dev server (a friends table and its result), so it runs only on a
// scratch branch (`PLAY_FRIENDS_BRANCH`, checked by the seed), and the dev server must run on the same branch.
async function friendsWalk(browser, width) {
  const context = await browser.newContext({ viewport: width.viewport });
  const page = await context.newPage();
  const L = (s) => `${width.label}: friends: ${s}`;
  const bodies = [];
  page.on("request", (r) => {
    const b = r.postData();
    if (b && counted(r.url())) bodies.push({ url: r.url(), b });
  });
  try {
    await signIn(page);
    const userId = await page.evaluate(() => window.Clerk.user?.id ?? null);
    if (!userId) throw new Error("no signed-in user id");
    seedFriend(userId);
    await page.evaluate(() => localStorage.clear());

    // Fork B: from Home's Start your seat has no deck, so with Peter seated the decks step holds Next until you pick
    // one; the held Next sets no table and says why. Picking your deck lets it go.
    await page.goto(`${BASE}/play?from=home`, { waitUntil: "domcontentloaded", timeout: 180_000 });
    await page.getByTestId("who-tiles").waitFor({ timeout: 60_000 });
    await page.getByRole("checkbox", { name: /Peter/ }).click();
    await page.getByTestId("who-next").click();
    const decksStep = page.getByTestId("who-decks");
    await decksStep.waitFor();
    const done = page.getByTestId("who-done");
    const hint = page.getByTestId("who-needs-deck");
    const heldWhy = (await disabled(done)) && (await hint.count()) === 1 && (await hint.getAttribute("role")) === "status" && /Pick your deck to play with friends\./.test(await hint.innerText());
    report(L("with a friend seated and no deck on your seat, the decks step holds Next and says why (fork B)"), heldWhy);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/needs-deck-${width.label}.png` });
    const posts = bodies.length;
    // Playwright counts aria-disabled as not actionable, so force the press a reader can still make.
    await done.click({ force: true });
    await page.waitForTimeout(500);
    // Only the app's own requests count: a third-party beacon (analytics) can land in the window.
    const sent = bodies.slice(posts).filter(({ url }) => url.startsWith(BASE));
    report(L("the held Next sets no table and stays on the decks step"), sent.length === 0 && (await decksStep.count()) === 1 && (await page.getByTestId("setup-players").count()) === 0, `${sent.length} posts${sent.map(({ url }) => ` ${new URL(url).pathname}`).join("")}`);
    await decksStep.getByRole("button").first().click();
    await page.getByRole("dialog").locator("li button").first().click();
    await decksStep.waitFor();
    report(L("picking your deck lets Next go and clears the line"), !(await disabled(done)) && (await hint.count()) === 0);
    await page.evaluate(() => localStorage.clear());

    // A guests-only table is not held: the ruling covers friends.
    await page.goto(`${BASE}/play?from=home`, { waitUntil: "domcontentloaded", timeout: 180_000 });
    await page.getByTestId("who-tiles").waitFor({ timeout: 60_000 });
    await page.getByTestId("who-guest-open").click();
    await page.getByTestId("who-guest-name").fill(GUESTS[0]);
    await page.getByTestId("who-guest-seat").click();
    await page.getByTestId("who-next").click();
    await decksStep.waitFor();
    report(L("a guests-only table with no deck on your seat is not held"), !(await disabled(done)) && (await hint.count()) === 0);
    await page.evaluate(() => localStorage.clear());

    // A viewer with no decks has nothing to pick, so a friends table is not held for them.
    viewerDecks(userId, "park");
    try {
      await page.goto(`${BASE}/play?from=home`, { waitUntil: "domcontentloaded", timeout: 180_000 });
      await page.getByTestId("who-tiles").waitFor({ timeout: 60_000 });
      await page.getByRole("checkbox", { name: /Peter/ }).click();
      await page.getByTestId("who-next").click();
      await decksStep.waitFor();
      const rowDead = (await decksStep.getByRole("button").first().getAttribute("aria-disabled")) === "true";
      report(L("a viewer with no decks seated with a friend is not held"), rowDead && !(await disabled(done)) && (await hint.count()) === 0, rowDead ? "" : "precondition: your row still opens a deck list");
    } finally {
      viewerDecks(userId, "unpark");
    }
    await page.evaluate(() => localStorage.clear());

    await page.goto(`${BASE}/play?deck=${DECK}`, { waitUntil: "domcontentloaded", timeout: 180_000 });
    await page.getByTestId("who-tiles").waitFor({ timeout: 60_000 });
    const peter = page.getByRole("checkbox", { name: /Peter/ });
    report(L("Peter's tile reads no decks yet"), (await peter.count()) === 1 && /no decks yet/.test(await peter.innerText()));
    await peter.click();
    await page.getByTestId("who-guest-open").click();
    await page.getByTestId("who-guest-name").fill(GUESTS[0]);
    await page.getByTestId("who-guest-seat").click();
    await page.getByTestId("who-next").click();
    await page.getByTestId("who-decks").waitFor();

    // The first Done is refused: the server action's POST answers 500, as a table the server will not set would.
    let refuse = true;
    await page.route(`${BASE}/play**`, async (route) => {
      const r = route.request();
      if (refuse && r.method() === "POST" && r.headers()["next-action"]) {
        refuse = false;
        return route.fulfill({ status: 500, body: "refused" });
      }
      return route.continue();
    });
    await page.getByTestId("who-done").click();
    const failed = page.getByTestId("who-failed");
    await failed.waitFor({ timeout: 15_000 }).catch(() => {});
    report(L("a refused table keeps the sheet open with the error"), (await failed.count()) === 1 && /couldn.t set the table/.test(await failed.innerText()) && (await page.getByTestId("setup-players").count()) === 0);
    await page.unroute(`${BASE}/play**`);

    await page.getByTestId("who-done").click();
    const players = page.getByTestId("setup-players");
    await players.waitFor({ timeout: 30_000 });
    const sr = await players.locator(".sr-only").innerText();
    report(L("setup names you, Peter and the guest"), /you/.test(sr) && /Peter/.test(sr) && /Sam Reyes \(guest\)/.test(sr), sr);
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.locator("[data-testid='panel-name']").first().waitFor({ timeout: 15_000 });
    const held = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("the99.tracker.play."));
      return key ? JSON.parse(localStorage.getItem(key) ?? "null") : null;
    });
    const table = held?.game?.config?.snapshot?.table ?? null;
    report(L("the held game keeps its friends table"), typeof table === "string" && table.length > 0, String(table));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-friends-${width.label}.png` });

    // End it: the guest out first, then Peter, so the viewer wins and the guest finishes last.
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("the99.tracker.play."));
      const h = JSON.parse(localStorage.getItem(key) ?? "null");
      const others = h.game.config.snapshot.players.filter((p) => !p.you).sort((a, b) => Number(!a.guest) - Number(!b.guest));
      for (const p of others) h.game.log.push({ t: "life", seat: p.seat, delta: -40 });
      localStorage.setItem(key, JSON.stringify(h));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    const result = page.getByTestId("tracker-result");
    await result.waitFor({ timeout: 30_000 });
    const log = result.locator("a[data-testid='result-log']");
    await log.waitFor({ timeout: 30_000 }).catch(() => {});
    const href = (await log.count()) ? ((await log.getAttribute("href")) ?? "") : "";
    const sub = await result.getByTestId("result-log-sub").innerText().catch(() => "");
    report(
      L("the result saves to the friends table"),
      href.includes(`table=${encodeURIComponent(table ?? "")}`) && !/didn.t save/.test(sub),
      `${href} / ${sub.replace(/\s+/g, " ")}`,
    );
    const leaked = bodies.filter(({ b }) => carries(b, GUESTS).length > 0);
    const actions = bodies.length;
    report(L("no request body carries the guest's name"), leaked.length === 0 && actions > 0, `${leaked.length} of ${actions}${leaked.map(({ url, b }) => ` ${new URL(url).pathname}:${carries(b, GUESTS).join("+")}`).join("")}`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-friends-result-${width.label}.png` });
  } catch (error) {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-friends-stopped-${width.label}.png` }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

const held = (page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("the99.tracker.play."));
    return key ? JSON.parse(localStorage.getItem(key) ?? "null") : null;
  });

// Seat one guest and start, from whichever /play the page is on.
async function startWithGuest(page) {
  const tiles = page.getByTestId("who-tiles");
  await tiles.waitFor({ timeout: 60_000 });
  await page.getByTestId("who-guest-open").click();
  await page.getByTestId("who-guest-name").fill("Cy");
  await page.getByTestId("who-guest-name").press("Enter");
  await page.getByTestId("who-next").click();
  await page.getByTestId("who-done").click();
  await page.getByTestId("setup-players").waitFor({ timeout: 15_000 });
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.locator("[data-testid='panel-name']").first().waitFor({ timeout: 15_000 });
}

// End the held game as taps would (the guest to 0), then reload onto its result.
async function endGame(page) {
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("the99.tracker.play."));
    const h = JSON.parse(localStorage.getItem(key) ?? "null");
    for (const p of h.game.config.snapshot.players.filter((x) => x.guest)) h.game.log.push({ t: "life", seat: p.seat, delta: -40 });
    localStorage.setItem(key, JSON.stringify(h));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByTestId("tracker-result").waitFor({ timeout: 30_000 });
}

// The viewer's tile is the sheet's first; its art is an <img> or, with none, initials.
const viewerArt = (page) => page.getByTestId("who-tiles").getByRole("checkbox").first().locator("img").getAttribute("src", { timeout: 5_000 }).catch(() => null);
const sheetOpen = async (page) => (await page.getByTestId("who-tiles").waitFor({ timeout: 30_000 }).then(() => true, () => false)) && (await page.getByTestId("tracker-result").count()) === 0;

async function entryWalk(browser, width) {
  const context = await browser.newContext({ viewport: width.viewport });
  const page = await context.newPage();
  const L = (s) => `${width.label}: ${s}`;
  const go = (path) => page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 180_000 });
  try {
    await signIn(page);
    await page.evaluate(() => localStorage.clear());

    // #3565: Close on Track a game's sheet goes back to the deck's Games tab.
    await go(`/play?deck=${DECK}`);
    await page.getByTestId("who-tiles").waitFor({ timeout: 60_000 });
    const deckArt = await viewerArt(page);
    await page.getByRole("button", { name: "Close", exact: true }).first().click();
    await page.waitForURL((u) => u.pathname === `/decks/${DECK}`, { timeout: 60_000 }).catch(() => {});
    const back = new URL(page.url());
    report(L("Close on Track a game's sheet returns to the deck's Games tab (#3565)"), back.pathname === `/decks/${DECK}` && back.searchParams.get("tab") === "games", back.pathname + back.search);

    // #3564: Home's Start seats the viewer on no deck, drawing the signature card (or initials), not the deck's art.
    await go("/play?from=home");
    await page.getByTestId("who-tiles").waitFor({ timeout: 60_000 });
    const homeArt = await viewerArt(page);
    // #3566: the viewer's tile draws their signature card (or initials, with none), deck or not, as a friend's tile does;
    // Track a game's deck shows on the decks step, never on the tile. Either way the tile matches Home's, which seats no deck.
    report(L("Track a game draws the signature card on the viewer's tile, not the deck's art (#3566)"), deckArt === homeArt, `track ${deckArt === homeArt ? "same as home" : "other art"} / home ${homeArt ? "signature" : "initials"}`);
    await page.getByRole("button", { name: "Close", exact: true }).first().click();
    await page.waitForURL((u) => u.pathname === "/", { timeout: 60_000 }).catch(() => {});
    report(L("Close on Home's sheet returns to Home (#3565)"), new URL(page.url()).pathname === "/", new URL(page.url()).pathname);

    // #3567, no Log: a game with no deck on the viewer's seat is done once it ends.
    await go("/play?from=home");
    await startWithGuest(page);
    const you = (await held(page))?.game?.config?.snapshot?.players?.find((p) => p.you);
    report(L("the game Home's Start seats has no deck on the viewer's seat (#3564)"), !!you && !you.deckId && you.art === homeArt, `deckId ${you?.deckId ?? "none"}, art ${you?.art === homeArt ? "signature" : String(you?.art)}`);
    report(L("?from= leaves the address bar once read"), !/[?&]from=/.test(await page.evaluate(() => location.search)));
    await endGame(page);
    const noLog = (await page.getByTestId("result-log").count()) === 0;
    await page.reload({ waitUntil: "domcontentloaded" });
    const kept = await page.getByTestId("tracker-result").waitFor({ timeout: 30_000 }).then(() => true, () => false);
    report(L("a no-Log result survives a reload"), noLog && kept, `log ${noLog ? "absent" : "present"}`);
    await page.getByTestId("result-back").click();
    await page.waitForURL((u) => u.pathname === "/", { timeout: 60_000 });
    await go("/play?from=home");
    report(L("after a no-Log game ends, Home's Start opens Who's playing (#3567)"), await sheetOpen(page));

    // Game start (4.6) PR 2: Start a new game keeps the ended game (its result is saved when it ends) and says where it is.
    await page.evaluate(() => localStorage.clear());
    await go(`/play?deck=${DECK}`);
    await startWithGuest(page);
    await endGame(page);
    await page.getByTestId("result-new-game").click();
    const asked = await page.getByTestId("who-decks").waitFor({ timeout: 15_000 }).then(() => true, () => false);
    report(L("Start a new game opens tonight's decks over the result, and the game is still held"), asked && (await page.getByTestId("tracker-result").count()) === 1 && (await held(page)) !== null);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-entry-new-game-${width.label}.png` });
    await page.getByRole("button", { name: "Close", exact: true }).first().click();
    report(L("closing it goes back to the result, with nothing lost"), (await page.getByTestId("who-decks").count()) === 0 && (await page.getByTestId("tracker-result").count()) === 1 && (await held(page)) !== null);
    await page.getByTestId("result-new-game").click();
    await page.getByTestId("who-done").click();
    const keptToast = await page.getByRole("status").filter({ hasText: "Your last game is in Game to log on Home." }).waitFor({ timeout: 15_000 }).then(() => true, () => false);
    const atSetup = await page.getByTestId("tracker-setup").waitFor({ timeout: 15_000 }).then(() => true, () => false);
    report(L("Next opens setup with the kept-game toast"), keptToast && atSetup);
    report(L("Next sets the device's game aside"), (await held(page)) === null);

    // Game start (4.6) PR 3: the kept game is on Home as a Game to log card (two or more start collapsed, so open it);
    // Log carries its id, the ✕ hides a tracker game with an Undo, and saving the log takes that game off the card.
    await go("/");
    const card = page.getByTestId("home-log-card");
    const onHome = await card.first().waitFor({ timeout: 60_000 }).then(() => true, () => false);
    report(L("the kept game draws a Game to log card on Home"), onHome);
    const expand = page.getByTestId("home-log-expand");
    const opened = async () => {
      if ((await expand.count()) > 0) await expand.click();
      await page.getByTestId("home-log-hide").first().waitFor({ timeout: 15_000 });
    };
    await opened();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-entry-home-card-${width.label}.png` });
    const links = page.locator("[data-testid='home-log-open'], [data-testid='home-log-row'] a");
    const href = (await links.count()) > 0 ? await links.first().getAttribute("href") : null;
    const gameId = href?.match(/[?&]tracked=(\d+)/)?.[1] ?? null;
    report(L("Log opens the deck's Games tab with the game's id"), !!gameId && href.includes(`/decks/${DECK}`), String(href));
    const hides = page.getByTestId("home-log-hide");
    const before = await hides.count();
    await hides.first().click();
    const undo = page.getByRole("button", { name: "Undo" });
    report(L("the ✕ hides the tracker game and offers Undo"), await undo.waitFor({ timeout: 15_000 }).then(() => true, () => false));
    await undo.click();
    await page.waitForTimeout(1500);
    report(L("Undo brings the game back"), (await hides.count()) === before);
    await page.reload({ waitUntil: "domcontentloaded" });
    await card.first().waitFor({ timeout: 60_000 });
    await opened();
    report(L("an undone hide survives a reload"), (await hides.count()) === before);
    await links.first().click();
    await page.waitForURL(/\/decks\//, { timeout: 60_000 });
    const save = page.getByRole("button", { name: "Save this game" });
    await save.waitFor({ timeout: 60_000 });
    await save.click();
    await page.getByTestId("log-from").waitFor({ state: "detached", timeout: 30_000 });
    await page.waitForTimeout(1500);
    await go("/");
    await page.waitForLoadState("domcontentloaded");
    await page.waitForTimeout(2500);
    if ((await expand.count()) > 0) await expand.click().catch(() => {});
    const still = await page.locator(`a[href*='tracked=${gameId}']`).count();
    report(L("after the log is saved, that game is gone from Home"), gameId !== null && still === 0, `${still} link(s) still carry ${gameId}`);

    // #3567, with Log: kept until Log is pressed, then Home's Start is fresh.
    await page.evaluate(() => localStorage.clear());
    await go(`/play?deck=${DECK}`);
    await startWithGuest(page);
    await endGame(page);
    const log = page.getByTestId("tracker-result").locator("a[data-testid='result-log']");
    await go("/play?from=home");
    const stillThere = await page.getByTestId("tracker-result").waitFor({ timeout: 30_000 }).then(() => true, () => false);
    report(L("an ended game not yet logged keeps its result and Log on Home's Start"), stillThere && (await log.count()) === 1);
    await log.click();
    await page.waitForURL(/\/decks\//, { timeout: 60_000 });
    report(L("Log stamps the held game logged"), typeof (await held(page))?.game?.loggedAt === "number");
    await go("/play?from=home");
    report(L("after Log, Home's Start opens Who's playing (#3567)"), await sheetOpen(page));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-entry-fresh-${width.label}.png` });
  } catch (error) {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-entry-fixes-stopped-${width.label}.png` }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const width of WIDTHS) {
    try {
      await walk(browser, width);
    } catch (error) {
      report(`${width.label}: the walk stopped`, false, String(error?.message ?? error).split("\n")[0]);
    }
    try {
      await entryWalk(browser, width);
    } catch (error) {
      report(`${width.label}: the entry walk stopped`, false, String(error?.message ?? error).split("\n")[0]);
    }
    if (!FRIENDS_BRANCH) {
      report(`${width.label}: friends walk (set PLAY_FRIENDS_BRANCH to a scratch branch)`, false, "not run");
      continue;
    }
    try {
      await friendsWalk(browser, width);
    } catch (error) {
      report(`${width.label}: the friends walk stopped`, false, String(error?.message ?? error).split("\n")[0]);
    }
  }
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
process.exitCode = failures ? 1 : 0;
