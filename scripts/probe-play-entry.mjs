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
// It writes nothing to the database: the game lives in the browser. Local dev server only.
//
//   PROBE_BASE=http://localhost:3392 node scripts/probe-play-entry.mjs
// Optional: PROBE_SHOTS=<dir> to keep a photograph of each width.
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { requireEnv } from "./lib/env.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL"]);
if (!EMAIL.includes("+clerk_test")) throw new Error("Use a +clerk_test account (see the local-auth note).");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) throw new Error("This probe runs against a local dev server only.");
const SHOTS = process.env.PROBE_SHOTS;
const WIDTHS = [
  { label: 390, viewport: { width: 390, height: 844 } },
  { label: 1300, viewport: { width: 1300, height: 820 } },
];
const GUESTS = ["Sam Reyes", "Ada", "Bo", "Cy", "Di"];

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
  }, EMAIL);
  if (failure) throw new Error(`Clerk sign-in failed: ${failure}`);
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
    if (b) bodies.push(b);
  });
  try {
    await signIn(page);
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE}/play`, { waitUntil: "domcontentloaded", timeout: 180_000 });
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

    const leaked = bodies.filter((b) => GUESTS.some((g) => b.includes(g)));
    report(L("no request body carries a guest's name"), leaked.length === 0, `${leaked.length} of ${bodies.length}`);
    report(L("the board with guests is marked off PostHog's autocapture"), (await page.locator("[data-testid='play-board'].ph-no-capture").count()) === 1);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/play-entry-${width.label}.png` });

    // Log this game (B1b): end the game as taps would (every guest to 0, appended to the held log), then press the
    // result's Log this game. The viewer's seat starts on their last game's deck, so the link is live.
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
    report(L("the result's Log this game carries the player count and a win"), ended === 3 && /^\/decks\/[^/?]+\?tab=games&players=4&result=win$/.test(href), href);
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

await clerkSetup();
const browser = await chromium.launch();
try {
  for (const width of WIDTHS) {
    try {
      await walk(browser, width);
    } catch (error) {
      report(`${width.label}: the walk stopped`, false, String(error?.message ?? error).split("\n")[0]);
    }
  }
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
process.exitCode = failures ? 1 : 0;
