import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ userId: null as string | null, createdAt: 0, over: vi.fn(), claim: vi.fn(), count: vi.fn(), capture: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: m.userId }), currentUser: async () => ({ createdAt: m.createdAt }) }));
vi.mock("../../../lib/rate/anon", () => ({ overAnonymousLimit: m.over }));
vi.mock("../../../lib/source-links/store", () => ({ claimAccountSource: m.claim, countSourceVisit: m.count }));
vi.mock("../../../lib/sentry/capture", () => ({ captureServerError: m.capture }));

import { markValue, SOURCE_COOKIE } from "../../../lib/source-links/rule";
import { POST } from "./route";

const OPENED = new Date("2027-01-28T12:00:00Z");
const mark = (counted: boolean) => markValue({ slug: "reddit", at: OPENED, counted });
const post = (cookie?: string) => POST(new NextRequest("https://the99.test/api/source-link", { method: "POST", headers: cookie ? { cookie: `${SOURCE_COOKIE}=${cookie}` } : {} }));
const GONE = /came_from=;.*Expires=Thu, 01 Jan 1970/;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-28T13:00:00Z"), toFake: ["Date"] });
  m.userId = null;
  m.over.mockReset().mockResolvedValue(false);
  m.claim.mockReset().mockResolvedValue(undefined);
  m.count.mockReset().mockResolvedValue(undefined);
  m.capture.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("POST /api/source-link, signed out", () => {
  it("counts the visit and marks it counted, then counts nothing more", async () => {
    const res = await post(mark(false));
    expect(res.status).toBe(204);
    expect(m.count).toHaveBeenCalledWith("reddit");
    expect(res.headers.get("set-cookie")).toContain(`${SOURCE_COOKIE}=${mark(true)};`);
    await post(mark(true));
    expect(m.count).toHaveBeenCalledTimes(1);
    expect(m.claim).not.toHaveBeenCalled();
  });

  it("over the limit, counts nothing and asks no more", async () => {
    m.over.mockResolvedValue(true);
    expect((await post(mark(false))).headers.get("set-cookie")).toContain(mark(true));
    expect(m.count).not.toHaveBeenCalled();
  });

  it("drops a cookie it cannot read", async () => {
    expect((await post("junk")).headers.get("set-cookie")).toMatch(GONE);
    expect(m.count).not.toHaveBeenCalled();
  });
});

describe("POST /api/source-link, signed in", () => {
  beforeEach(() => { m.userId = "user_1"; });

  it("saves the link with an account made after it was opened, then forgets it", async () => {
    m.createdAt = OPENED.getTime() + 60_000;
    expect((await post(mark(true))).headers.get("set-cookie")).toMatch(GONE);
    expect(m.claim).toHaveBeenCalledWith("user_1", new Date(m.createdAt), "reddit");
    expect(m.count).not.toHaveBeenCalled();
  });

  it("never counts a member who opened a link later as its sign-up", async () => {
    m.createdAt = OPENED.getTime() - 1;
    expect((await post(mark(true))).headers.get("set-cookie")).toMatch(GONE);
    expect(m.claim).not.toHaveBeenCalled();
  });

  it("keeps the cookie when the save fails, so the next page tries again", async () => {
    m.createdAt = OPENED.getTime() + 60_000;
    m.claim.mockRejectedValue(new Error("down"));
    const res = await post(mark(true));
    expect(res.status).toBe(500);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(m.capture).toHaveBeenCalledTimes(1);
  });
});
