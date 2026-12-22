// probe:sign-up-launch: /sign-up with no invitation, signed out, in a real browser at 390x844 and 1300x900.
//
// The claim: the invite-only page carries the landing's "Tell me at launch" panel (the same `LaunchPanel` the landing
// draws), under Sign in, inside the column and the viewport; its field takes typing and refuses a malformed address in
// the panel's own words.
//
// Why it needs an engine: the panel is a client component inside a server page; whether it renders inside the column,
// within the viewport and with a working field is a layout and hydration claim jsdom cannot make.
//
// Needs `OPEN_SIGN_UP_ENABLED` off in the dev server's database: with it on, /sign-up is the open sign-up and has no panel.
//
// READ-ONLY and signed out: it never sends a well-formed address, so no launch-list row is written (a malformed one is
// refused in the browser before the action runs).
//
//   PROBE_BASE=http://localhost:3361 pnpm probe:sign-up-launch
import { chromium } from "playwright";

const BASE = process.env.PROBE_BASE ?? "http://localhost:3000";
{
  const u = new URL(BASE);
  if (u.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(u.hostname) || u.port === "") {
    throw new Error(`refusing PROBE_BASE ${BASE}: a loopback dev server with a port only`);
  }
}

const WIDTHS = [
  { name: "390", width: 390, height: 844, phone: true },
  { name: "1300", width: 1300, height: 900, phone: false },
];

let failures = 0;
let passes = 0;
function check(width, label, ok, detail = "") {
  if (ok) passes++;
  else failures++;
  console.log(`${ok ? "PASS" : "FAIL"} [${width}] ${label}${detail ? ` (${detail})` : ""}`);
}

const browser = await chromium.launch();
try {
  for (const w of WIDTHS) {
    const context = await browser.newContext({
      viewport: { width: w.width, height: w.height },
      serviceWorkers: "block",
      isMobile: w.phone,
      hasTouch: w.phone,
    });
    const page = await context.newPage();
    try {
      const res = await page.goto(`${BASE}/sign-up`, { waitUntil: "domcontentloaded" });
      check(w.name, "/sign-up answers 200 and stays put", res?.status() === 200 && new URL(page.url()).pathname === "/sign-up", `status=${res?.status()} at ${new URL(page.url()).pathname}`);

      const panel = page.locator("main [data-testid=launch-panel]");
      const shown = await panel.waitFor({ timeout: 60_000 }).then(() => true, () => false);
      check(w.name, "the launch panel is on the page", shown);
      // The page's own line already says what to do with an invitation; the panel's fine print would repeat it.
      const invitationLines = await page.locator("main").getByText(/^Have an invitation/).count();
      check(w.name, "the invitation advice appears once, the page's own line", invitationLines === 1, `lines=${invitationLines}`);
      if (!shown) continue;

      // Under Sign in, and inside both the viewport and the page (no sideways scroll).
      const signIn = page.getByRole("button", { name: "Sign in", exact: true });
      const [p, s] = [await panel.boundingBox(), await signIn.boundingBox()];
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(
        w.name,
        "the panel sits under Sign in, within the viewport, with no sideways scroll",
        p && s && p.y >= s.y + s.height && p.x >= 0 && p.x + p.width <= w.width && sideways <= 0,
        `panel x=${p?.x.toFixed(0)}..${(p ? p.x + p.width : 0).toFixed(0)} y=${p?.y.toFixed(0)}, sign-in bottom=${s ? (s.y + s.height).toFixed(0) : "?"}, overflow=${sideways}`,
      );

      // The field takes typing and refuses a malformed address in the panel's own words, before anything is sent.
      const field = panel.locator("input[type=email]");
      if (w.phone) await field.tap();
      else await field.click();
      await field.pressSequentially("not-an-address");
      await field.press("Enter");
      const invalid = await field.getAttribute("aria-invalid").catch(() => null);
      check(w.name, "a malformed address is refused in the field", invalid === "true" && (await field.inputValue()) === "not-an-address", `aria-invalid=${invalid}`);
    } catch (error) {
      check(w.name, "the run reached its checks", false, String(error).split("\n")[0]);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures > 0 || passes === 0 ? 1 : 0);
