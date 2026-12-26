// probe:creator-note — the creator note, pressed in a real browser at 390x844 and 1300x820 (discovery R4 PR C, board
// `Note`): About's row sits under the index line and above the tiles; `Read it` opens the note over About; the note draws
// Hugh's face, the band, the letter's pulled-out line and the signature; the pen-script signature face loads only once the
// note opens; the band's loops run, and under prefers-reduced-motion nothing animates; the ✕ closes it. It also
// photographs the row, the note's top and its foot into PROBE_SHEET (default: the OS temp dir) for the contact sheet.
// Opening About records the visit in the probe account's own `user_prefs` row: point DATABASE_URL at local-dev or a scratch branch.
//
//   PROBE_BASE=http://localhost:3347 PROBE_SHEET=<dir> pnpm probe:creator-note
import { clerkSetup, setupClerkTestingToken } from "@clerk/testing/playwright";
import { chromium } from "playwright";
import { tmpdir } from "node:os";
import { requireEnv } from "./lib/env.mjs";
import { aboutSql } from "./lib/about-clear.mjs";
import { assertNotSharedBranch } from "./lib/scratch-branch.mjs";

const { E2E_AUDIT_USER_EMAIL: EMAIL } = requireEnv(["E2E_AUDIT_USER_EMAIL"]);
if (!EMAIL.includes("+clerk_test")) throw new Error("Use a +clerk_test account (see the local-auth note).");
const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
const SHEET = process.env.PROBE_SHEET ?? tmpdir();
// The Scryfall id of the printing Hugh's own account draws as its signature card: Dogmeat, Ever Loyal, pip 340.
const HUGH_PRINTING = "ecda442d-cee3-4c92-b84b-bc6851d2c046";

const WIDTHS = [
  { label: 390, viewport: { width: 390, height: 844 } },
  { label: 1300, viewport: { width: 1300, height: 820 } },
];

let failures = 0;
function report(label, ok, detail = "") {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
  return ok;
}

async function signIn(page) {
  await setupClerkTestingToken({ page });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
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

/** What the band's moving parts are doing: [selector, animation names] for each. */
const animations = (page) =>
  page.evaluate(() =>
    [".note-card-back", ".note-card-mid", ".note-card-front", ".note-float", ".note-spark", ".note-spark > span"].map((sel) => {
      const els = [...document.querySelectorAll(`[data-creator-note] ${sel}`)];
      return [sel, els.length, els.filter((el) => getComputedStyle(el).animationName !== "none").length];
    }),
  );

async function walk(browser, width, reduced) {
  const tag = `${width.label}${reduced ? " reduced" : ""}`;
  const L = (s) => `${tag}: ${s}`;
  const context = await browser.newContext({ viewport: width.viewport, reducedMotion: reduced ? "reduce" : "no-preference" });
  const page = await context.newPage();
  const fonts = [];
  page.on("response", (r) => {
    if (/\.woff2(\?|$)/.test(r.url())) fonts.push(r.url());
  });
  await signIn(page);
  await page.goto(`${BASE}/about`, { waitUntil: "networkidle" });

  const row = page.locator("[data-about-note]");
  await row.waitFor({ timeout: 20_000 });
  const order = await page.evaluate(() => {
    const note = document.querySelector("[data-about-note]");
    const tiles = document.querySelector("[data-about-index]");
    const h1 = document.querySelector("h1");
    return {
      belowHead: !!(h1 && h1.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING),
      aboveTiles: !!(tiles && note.compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING),
      face: note.querySelector("img")?.getBoundingClientRect().width,
      faceSrc: note.querySelector("img")?.getAttribute("src") ?? "",
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  report(L("About's row sits under the head and above the tiles"), order.belowHead && order.aboveTiles);
  report(L("the row's face is Hugh's printing (Dogmeat, pip 340)"), order.faceSrc.includes(HUGH_PRINTING), order.faceSrc);
  report(L("the row's face is 40 wide"), Math.round(order.face) === 40, String(order.face));
  if (!reduced) {
    await row.screenshot({ path: `${SHEET}/note-row-${width.label}.png` });
    await page.screenshot({ path: `${SHEET}/about-${width.label}.png` });
  }

  const before = fonts.length;
  await row.getByRole("button").click();
  const note = page.locator("[data-creator-note]");
  await note.waitFor({ timeout: 10_000 });
  await page.waitForTimeout(1500);
  report(L("Read it opens the note, titled"), (await note.getAttribute("aria-label")) !== null);

  const facts = await note.evaluate((el) => {
    const img = el.querySelector("img");
    const sig = el.querySelector("[data-note-signature]");
    const pull = [...el.querySelectorAll("p")].find((p) => getComputedStyle(p).textAlign === "center");
    const band = el.querySelector("[data-note-band]").getBoundingClientRect();
    const sheet = el.getBoundingClientRect();
    return {
      faceLoaded: !!img && img.naturalWidth > 0,
      face: img?.getBoundingClientRect().width,
      faceSrc: img?.getAttribute("src") ?? "",
      sig: !!sig && getComputedStyle(sig).fontSize,
      sigText: sig?.textContent,
      sigFace: !!sig && [...document.fonts].some((f) => f.status === "loaded" && f.family.replace(/["']/g, "") === getComputedStyle(sig).fontFamily.split(",")[0].replace(/["']/g, "")),
      pull: !!pull,
      sparks: el.querySelectorAll(".note-spark").length,
      bandH: band.height,
      sheetW: sheet.width,
      drop: getComputedStyle(el.querySelector("p"), "::first-letter").fontSize,
    };
  });
  report(L("the face loads"), facts.faceLoaded);
  report(L("the note's face is Hugh's printing (Dogmeat, pip 340)"), facts.faceSrc.includes(HUGH_PRINTING), facts.faceSrc);
  report(L("the face is 56 (phone) or 64 (desktop)"), Math.round(facts.face) === (width.label >= 768 ? 64 : 56), String(facts.face));
  report(L("the band is 132 (phone) or 156 (desktop) tall"), Math.round(facts.bandH) === (width.label >= 768 ? 156 : 132), String(facts.bandH));
  report(L("six sparks"), facts.sparks === 6);
  report(L("the drop cap is 46"), facts.drop === "46px", facts.drop);
  report(L("the signature is 70 and reads Hugh"), facts.sig === "70px" && facts.sigText === "Hugh", `${facts.sig} ${facts.sigText}`);
  report(L("the signature draws in its own loaded face"), facts.sigFace);
  report(L("the last line is pulled out, centered"), facts.pull);
  if (width.label >= 768) report(L("the dialog is 640 wide"), Math.round(facts.sheetW) === 640, String(facts.sheetW));

  const loaded = fonts.slice(before);
  report(L("a face is fetched once the note opens"), loaded.length > 0, `${loaded.length} woff2 after open`);

  const anim = await animations(page);
  for (const [sel, count, running] of anim) {
    report(L(`${sel} ${reduced ? "does not animate" : "animates"}`), count > 0 && running === (reduced ? 0 : count), `${running}/${count}`);
  }
  if (!reduced) {
    // The float and the twinkle are loops: the front card's transform moves between two samples.
    const sample = () => page.locator("[data-creator-note] .note-float").evaluate((el) => getComputedStyle(el).transform);
    const a = await sample();
    await page.waitForTimeout(1400);
    const b = await sample();
    report(L("the front card floats"), a !== b, `${a} → ${b}`);
  }

  if (!reduced) await page.screenshot({ path: `${SHEET}/note-top-${width.label}.png` });
  const scroller = note.locator("[tabindex='0']");
  await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.waitForTimeout(400);
  if (!reduced) await page.screenshot({ path: `${SHEET}/note-foot-${width.label}.png` });
  report(L("no sideways scroll"), order.overflow <= 0, String(order.overflow));

  await note.getByRole("button", { name: /^Close$/ }).click();
  await note.waitFor({ state: "detached", timeout: 5_000 }).then(
    () => report(L("the ✕ closes the note"), true),
    () => report(L("the ✕ closes the note"), false),
  );
  await context.close();
}

{
  const [row] = await aboutSql()`select current_setting('neon.branch_id', true) as branch`;
  assertNotSharedBranch(row?.branch, "probe:creator-note");
}
await clerkSetup();
const browser = await chromium.launch();
try {
  for (const width of WIDTHS) {
    for (const reduced of [false, true]) {
      console.log(`\n${width.label}x${width.viewport.height}${reduced ? " reduced motion" : ""}`);
      try {
        await walk(browser, width, reduced);
      } catch (error) {
        report(`${width.label}${reduced ? " reduced" : ""}: the walk stopped`, false, String(error?.message ?? error).split("\n")[0]);
      }
    }
  }
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
process.exitCode = failures ? 1 : 0;
