// What the two halves of the `Measure decks` workflow share: which origins they may time, the timing account's sign-in
// (`src/lib/measure/`), and a browser the visitor counts never hear from. docs/agents/measure.md, "Timing production".
import { chromium } from "playwright";

const HOSTS = new Set(["https://the-99.dev", "https://staging.the-99.dev"]);
export const BASE = process.env.MEASURE_BASE ?? "https://the-99.dev";
if (!HOSTS.has(BASE)) throw new Error(`MEASURE_BASE must be one of ${[...HOSTS].join(", ")}`);
export const ROUNDS = Math.min(9, Math.max(1, Number(process.env.MEASURE_ROUNDS) || 4));
export const TIMEOUT = 45_000;

async function ticket() {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: bearer } = process.env;
  if (!url || !bearer) throw new Error("No GitHub identity: run this through the Measure decks workflow.");
  const identity = await fetch(`${url}&audience=the-99-measure`, { headers: { Authorization: `Bearer ${bearer}` } });
  if (!identity.ok) throw new Error(`GitHub's identity token answered ${identity.status}`);
  const answer = await fetch(`${BASE}/api/measure/session`, {
    method: "POST", headers: { Authorization: `Bearer ${(await identity.json()).value}` },
  });
  if (!answer.ok) throw new Error(`The sign-in answered ${answer.status}`);
  const value = (await answer.json()).ticket;
  console.log(`::add-mask::${value}`);
  return value;
}

/** PostHog and Sentry are refused by name rather than with a Playwright route, which would turn the browser's cache off. */
export const launch = () => chromium.launch({
  args: ["--host-resolver-rules=MAP *.posthog.com ~NOTFOUND, MAP *.sentry.io ~NOTFOUND"],
});

/** Signs in as the timing account and answers the page it did it on. Leave that page open: its Clerk keeps the session
 * cookie fresh, so no timed load pays for a refresh. */
export async function signIn(context) {
  const page = await context.newPage();
  await page.goto(`${BASE}/sign-in`, { waitUntil: "domcontentloaded", timeout: TIMEOUT });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: TIMEOUT });
  await page.evaluate(async (value) => {
    const attempt = await window.Clerk.client.signIn.create({ strategy: "ticket", ticket: value });
    if (attempt.status !== "complete") throw new Error(`sign-in status ${attempt.status}`);
    await window.Clerk.setActive({ session: attempt.createdSessionId });
  }, await ticket());
  return page;
}

/** The id Vercel logs a request under, which finds its `[perf]` line. */
export const requestId = async (response) => (await response.headerValue("x-vercel-id"))?.split("::").pop() ?? "none";
