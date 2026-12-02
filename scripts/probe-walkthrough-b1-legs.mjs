import { mkdirSync } from "node:fs";

const vpMid = (page) => Math.round(page.viewportSize().width / 2);

/** /play?from=home with nothing held: seat one guest and press Next to the deck step. */
async function toDeckStep(page, BASE) {
  // A client navigation from Home, as a reader does: the stripped `?from=` is adopted by Next while the sheet is in use.
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  // A slow connection: the page data for /play lands after the reader has picked, as it does on a phone.
  await page.route(/\/play.*_rsc=/, async (route) => { await new Promise((r) => setTimeout(r, 4000)); await route.continue(); });
  await page.getByTestId("home-tracker-start").click({ timeout: 60_000 });
  await page.getByText("Playing with someone not on The 99?").click({ timeout: 60_000 });
  await page.getByRole("textbox").fill("Guest One");
  await page.getByRole("button", { name: "Seat them" }).click();
  await page.getByRole("button", { name: /Next: decks/ }).click();
  await page.getByRole("button", { name: /Next: the table/ }).waitFor();
}

export function register({ leg, check, OUT, BASE }) {
  mkdirSync(OUT, { recursive: true });
  leg("toast-inert", async (page, vp) => {
    await page.goto(`${BASE}/collection`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await (vp.width >= 1000 ? page.getByText("Abrade", { exact: true }).first() : page.getByRole("button", { name: /^Abrade/ }).first()).click({ timeout: 60_000 });
    await page.getByText("All details").first().click({ timeout: 10_000 }).catch(() => {});
    await page.getByRole("button", { name: "Edit copies" }).first().click({ timeout: 10_000 });
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "More" }).first().click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.waitForTimeout(1500);
    const undo = page.getByRole("button", { name: /^Undo/ }).first();
    const raised = await undo.waitFor({ timeout: 8000 }).then(() => true, () => false);
    check(raised, `toast-inert @${vp.width}: an Edit copies save raises a toast with Undo over open card details`);
    if (!raised) return;
    const inert = await undo.evaluate((el) => !!el.closest("[inert]"));
    check(!inert, `toast-inert @${vp.width}: the toast's Undo is not inert while card details are open`);
    await page.screenshot({ path: `${OUT}/toast-inert-${vp.width}.png` });
    // A real press: Undo lands (the toast changes or leaves) with the details still open.
    await undo.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(800);
    const still = await page.getByRole("button", { name: /^Undo/ }).count();
    check(still === 0, `toast-inert @${vp.width}: pressing Undo takes the toast's action (the Undo is gone after)`);
  });
  leg("new-game", async (page, vp) => {
    await page.evaluate(() => { try { localStorage.clear(); } catch {} });
    await toDeckStep(page, BASE);
    await page.getByRole("button", { name: "Pick a deck" }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: /HD -Thorin/ }).first().click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/explore-${vp.width}.png` });
    await page.getByRole("button", { name: /Next: the table/ }).click();
    await page.getByRole("button", { name: "Start", exact: true }).click({ timeout: 30_000 });
    await page.waitForTimeout(6000);
    await page.mouse.click(Math.round(vp.width / 2), 420);
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "Your sheet" }).first().dispatchEvent("click");
    await page.getByTestId("tracker-sheet").waitFor({ timeout: 8000 });
    await page.getByRole("tab").last().dispatchEvent("click");
    await page.getByRole("button", { name: /End game/ }).dispatchEvent("click");
    await page.getByRole("button", { name: "You won" }).dispatchEvent("click");
    await page.getByTestId("tracker-result").waitFor({ timeout: 8000 });
    // Leave for Home with the ended game unlogged, then Start from there.
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForTimeout(3000);
    console.log(await page.evaluate(() => [...document.querySelectorAll("[data-testid^=home-tracker]")].map((e) => e.getAttribute("data-testid") + ":" + e.getAttribute("href")).join(" | ")));
    await page.locator("[data-testid=home-tracker-start],[data-testid=home-tracker-resume]").first().click({ timeout: 60_000 });
    await page.waitForTimeout(8000);
    await page.screenshot({ path: `${OUT}/explore-${vp.width}.png` }); console.log(page.url());
    await page.getByTestId("tracker-result").waitFor({ timeout: 45_000 });
    await page.screenshot({ path: `${OUT}/new-game-${vp.width}.png` });
    const choice = page.getByTestId("result-new-game");
    check((await choice.count()) === 1 && (await page.getByTestId("result-log").count()) === 1, `new-game @${vp.width}: Home Start shows the ended game's result with Log and Start a new game`);
    await choice.click();
    const asked = await page.getByRole("button", { name: /Next: decks/ }).waitFor({ timeout: 10_000 }).then(() => true, () => false);
    check(asked && (await page.getByTestId("tracker-result").count()) === 0, `new-game @${vp.width}: Start a new game closes the result and opens Who's playing`);
    await page.screenshot({ path: `${OUT}/new-game-after-${vp.width}.png` });
  });
  leg("notes", async (page, vp) => {
    await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForFunction(() => [...document.querySelectorAll("a[href^='/decks/']")].some((a) => /^\/decks\/[0-9a-f-]{30,}$/.test(a.getAttribute("href"))), null, { timeout: 90_000 });
    const href = (await page.locator("a[href^='/decks/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")))).find((h) => /^\/decks\/[^/?]+$/.test(h) && !/\/(import|new|shopping)$/.test(h) && h.length > 16);
    await page.goto(`${BASE}${href}?tab=notes`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.getByRole("tab", { name: /^Notes/ }).or(page.getByRole("button", { name: /^Notes/ })).first().dispatchEvent("click", {}, { timeout: 90_000 });
    const field = page.getByPlaceholder("Add a note").first();
    const shown = await field.waitFor({ timeout: 90_000 }).then(() => true, () => false);
    if (!shown) { await page.screenshot({ path: `${OUT}/explore-${vp.width}.png` }); console.log(page.url()); }
    check(shown, `notes @${vp.width}: the Notes field renders`);
    if (!shown) return;
    check((await field.evaluate((el) => el.tagName)) === "TEXTAREA", `notes @${vp.width}: the Notes field is a textarea`);
    await field.click();
    await field.fill("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty ".repeat(3));
    const rows = await field.evaluate((el) => el.scrollHeight > el.clientHeight + 1 ? "clipped" : "fits");
    check(rows === "fits", `notes @${vp.width}: a long note grows the field instead of clipping`);
    await page.getByRole("button", { name: "How card tags work" }).click();
    await page.waitForTimeout(400);
    const covered = await page.evaluate(() => {
      const tip = document.querySelector("[role=tooltip]");
      if (!tip) return "no-tip";
      const r = tip.getBoundingClientRect();
      const pts = [[r.left + 8, r.top + 8], [r.right - 8, r.top + 8], [r.left + r.width / 2, r.top + r.height / 2]];
      return pts.every(([x, y]) => { const e = document.elementFromPoint(x, y); return e && tip.contains(e); }) ? "clear" : "covered";
    });
    await page.screenshot({ path: `${OUT}/notes-${vp.width}.png` });
    check(covered === "clear", `notes @${vp.width}: the info tip draws above the page bars (${covered})`);
  });
  leg("delete-pane", async (page, vp) => {
    await page.goto(`${BASE}/decks`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    const trig = page.getByRole("button", { name: /^Actions for / }).first();
    await trig.waitFor({ timeout: 90_000 });
    await trig.dispatchEvent("click");
    await page.getByRole("button", { name: "Delete", exact: true }).first().dispatchEvent("click");
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/delete-pane-${vp.width}.png` });
    // The confirm and Keep labels sit on the button's vertical middle: the text's rect centre against the button's.
    const off = await page.evaluate(() => {
      const pane = document.querySelector("[data-delete-confirm]");
      if (!pane) return null;
      return [...pane.querySelectorAll("button")].map((b) => {
        const r = b.getBoundingClientRect();
        const range = document.createRange();
        const label = b.querySelector("span") ?? b;
        range.selectNodeContents(label.firstChild ?? label);
        const t = range.getBoundingClientRect();
        return Math.abs((t.top + t.height / 2) - (r.top + r.height / 2));
      });
    });
    check(!!off && off.length === 2 && off.every((d) => d <= 1.5), `delete-pane @${vp.width}: both labels sit on the button's vertical middle (off by ${off ? off.map((d) => d.toFixed(1)).join(", ") : "no pane"}px)`);
  });
  leg("remove-friend", async (page, vp) => {
    await page.goto(`${BASE}/friends`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    const trig = page.getByRole("button", { name: /Peter.* actions$/ }).first();
    await trig.waitFor({ timeout: 90_000 });
    // A press before hydration does nothing: press again until the menu reports open.
    for (let i = 0; i < 20 && (await trig.getAttribute("aria-expanded")) !== "true"; i++) {
      await trig.dispatchEvent("click");
      await page.waitForTimeout(1000);
    }
    await page.getByRole("button", { name: "Remove friend", exact: true }).dispatchEvent("click");
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/remove-friend-${vp.width}.png` });
    // The confirm sits whole inside the viewport (not squished or cut off), its buttons are tall enough to press, and
    // the labels sit on the button's vertical middle.
    const m = await page.evaluate(() => {
      const pane = document.querySelector("[data-delete-confirm]");
      if (!pane) return null;
      const r = pane.getBoundingClientRect();
      const btns = [...pane.querySelectorAll("button")].map((b) => {
        const br = b.getBoundingClientRect();
        const range = document.createRange();
        const label = b.querySelector("span") ?? b;
        range.selectNodeContents(label.firstChild ?? label);
        const t = range.getBoundingClientRect();
        return { h: br.height, off: Math.abs(t.top + t.height / 2 - (br.top + br.height / 2)) };
      });
      const panel = pane.closest("[role=dialog]");
      const pr = panel.getBoundingClientRect();
      return { top: pr.top, bottom: pr.bottom, left: pr.left, right: pr.right, vw: innerWidth, vh: innerHeight, clipped: panel.scrollHeight > panel.clientHeight + 1, btns };
    });
    check(!!m && m.top >= 0 && m.bottom <= m.vh && m.left >= 0 && m.right <= m.vw && !m.clipped, `remove-friend @${vp.width}: the confirm sits whole in the viewport (${m ? JSON.stringify({ t: m.top, b: m.bottom, vh: m.vh, clipped: m.clipped }) : "no pane"})`);
    check(!!m && m.btns.length === 2 && m.btns.every((b) => b.h >= (vp.width < 768 ? 44 : 30) && b.off <= 1.5), `remove-friend @${vp.width}: buttons 44px+ on the phone, labels centered (${m ? JSON.stringify(m.btns) : "no pane"})`);
  });
  leg("end-game", async (page, vp) => {
    await page.evaluate(() => { try { localStorage.clear(); } catch {} });
    await toDeckStep(page, BASE);
    await page.getByRole("button", { name: /Next: the table/ }).click();
    await page.getByRole("button", { name: "Start", exact: true }).click({ timeout: 30_000 });
    await page.waitForTimeout(6000);
    await page.mouse.click(Math.round(vp.width / 2), 420);
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "Your sheet" }).first().dispatchEvent("click");
    await page.getByTestId("tracker-sheet").waitFor({ timeout: 8000 });
    await page.getByRole("tab").last().dispatchEvent("click");
    const eg = page.getByRole("button", { name: /End game/ });
    await eg.waitFor();
    for (const width of [320, 390]) {
      if (width > vp.width && vp.width !== 1300) continue;
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(400);
      // The words' own line boxes: two rects at different tops means the label wrapped inside its 44px box.
      const tops = await eg.evaluate((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return [...new Set([...r.getClientRects()].map((q) => Math.round(q.top)))].length;
      });
      check(tops === 1, `end-game @${vp.width} (drawn at ${width}): End game stays on one line (${tops} line${tops === 1 ? "" : "s"})`);
      await page.getByTestId("tracker-sheet").screenshot({ path: `${OUT}/end-game-${vp.width}-at-${width}.png` });
    }
  });
  leg("play-next", async (page, vp) => {
    await page.evaluate(() => { try { localStorage.clear(); } catch {} });
    await toDeckStep(page, BASE);
    await page.getByRole("button", { name: /Next: the table/ }).click();
    // The flash was a second mount read that put the sheet back: watch for it for several seconds, not just at the end.
    let sheetBack = 0;
    for (let i = 0; i < 60; i++) {
      sheetBack += await page.getByRole("button", { name: /Next: the table|Next: decks/ }).count();
      await page.waitForTimeout(100);
    }
    console.log("url", page.url());
    check(sheetBack === 0, `play-next @${vp.width}: Who's playing stays gone after Next: the table`);
    await page.screenshot({ path: `${OUT}/play-next-${vp.width}.png` });
  });
}
