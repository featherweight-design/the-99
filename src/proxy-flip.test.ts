// A feature switch flipping on, walked through the REAL proxy, Home's line rule (`aboutLine`), a page visit's write
// (`afterVisit`) and the real About pages, whose labels and rules follow their features' switches. Everything between
// the copy model and the response is the code that ships.
//
// What it proves that the pure tests cannot: since the gate and the sheet retired (About visual PR 6b) the proxy says
// nothing about About on any load, and Home's banner tells a current reader a flipped unit once, until the visit that
// answers it. (A second flip telling only the new unit was walked here too until Suggested changes v2 retired,
// 2026-12-21: payments' credits sentences are the only About text a live switch still gates, so no second switch is
// left to flip.) The same walk in a browser is `probe:about-banner`.

import type { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ABOUT_VERSION } from "./lib/copy/about";
import { aboutLine } from "./lib/about/notice";
import { afterVisit, unseenUnits, visibleSections } from "./lib/about/pages-visible";
import { readerAt } from "@/test/about-reader";

const session = vi.fn(async () => ({ userId: "user_1" as string | null }));
const stored = { version: ABOUT_VERSION, ids: [] as string[] };

vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: (fn: unknown) => fn,
  createRouteMatcher: () => () => false,
}));
vi.mock("./lib/about/read", () => ({
  aboutVersionSeen: async () => stored.version,
  aboutSeen: async () => ({ version: stored.version, ids: [...stored.ids] }),
}));

const proxy = (await import("./proxy")).default as unknown as (
  auth: unknown,
  req: NextRequest,
) => Promise<NextResponse | undefined>;
const auth = Object.assign(session, { protect: vi.fn(async () => ({ userId: "user_1" })) });

const load = () => proxy(auth, new NextRequest("https://the99.test/", { headers: { accept: "text/html" } }));
const quiet = (res: NextResponse | undefined) => {
  expect(res?.headers.get("location")).toBeNull();
  expect(res?.headers.get("set-cookie")).toBeNull();
};

beforeEach(() => {
  // Current: the floor, every switched entry the reader was drawn with every switch off, and every unit drawn then
  // (a retired switch's units are always drawn, and a reader past them has seen them).
  stored.version = ABOUT_VERSION;
  stored.ids = [...readerAt(ABOUT_VERSION, process.env).ids];
  stored.ids = [...stored.ids, ...unseenUnits(visibleSections(process.env), { version: stored.version, ids: stored.ids }).flatMap((u) => u.ack)];
});
afterEach(() => {
  delete process.env.PAYMENTS_ENABLED;
});

describe("a switch flipped on", () => {
  const line = () => aboutLine({ version: stored.version, ids: [...stored.ids] }, visibleSections(process.env));
  const visit = (area: "decks") => {
    const after = afterVisit(visibleSections(process.env), area, { version: stored.version, ids: [...stored.ids] });
    stored.version = Math.max(stored.version, after.version);
    stored.ids = [...new Set([...stored.ids, ...after.ids])];
  };

  it("is told once on Home and settled by a visit; the proxy says nothing throughout", async () => {
    expect(line()).toBeNull();
    quiet(await load());

    // Payments switched on: Home names its credits sentence, and the proxy still redirects nowhere. (The swap tools, then
    // the Analysis tab, were the example here until SWAP_TOOLS_ENABLED and ANALYSIS_TAB_ENABLED retired: their units now
    // draw for every reader.)
    process.env.PAYMENTS_ENABLED = "true";
    const first = line();
    expect(first?.kind).toBe("launches");
    expect(first?.ids).toContain("rule/credits@PAYMENTS_ENABLED");
    quiet(await load());

    // The reader opens Decks (Show me lands there), which records that page's keys.
    visit("decks");
    expect(line()).toBeNull();
    // A later flip telling only its own unit was shown here with Suggested changes v2 until its switch retired
    // (2026-12-21). PAYMENTS_ENABLED, flipped above, is now the only live switch gating About text (the credits rule's
    // sentences), so there is no second one to flip; `pages-visible.test.ts` keeps the rule.
    quiet(await load());
  });
});
