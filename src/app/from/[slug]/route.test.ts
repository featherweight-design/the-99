import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ exists: vi.fn(), capture: vi.fn() }));
vi.mock("../../../lib/source-links/store", () => ({ sourceLinkExists: m.exists }));
vi.mock("../../../lib/sentry/capture", () => ({ captureServerError: m.capture }));

import { markValue, SOURCE_COOKIE } from "../../../lib/source-links/rule";
import { GET } from "./route";

const NOW = new Date("2027-01-28T12:00:00Z");
const open = (slug: string, cookie?: string) =>
  GET(new NextRequest(`https://the99.test/from/${slug}`, { headers: cookie ? { cookie: `${SOURCE_COOKIE}=${cookie}` } : {} }), { params: Promise.resolve({ slug }) });

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  m.exists.mockReset().mockResolvedValue(true);
  m.capture.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("/from/<slug>", () => {
  it("remembers the link, uncounted, and opens the home page", async () => {
    const res = await open("Reddit");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("/");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toContain(`${SOURCE_COOKIE}=${markValue({ slug: "reddit", at: NOW, counted: false })};`);
    expect(m.exists).toHaveBeenCalledWith("reddit");
  });

  it("opens the home page and remembers nothing for a link nobody made, a bad ending, or a failed read", async () => {
    m.exists.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error("down"));
    for (const slug of ["nope", "reddit", "a.b"]) {
      const res = await open(slug);
      expect(res.headers.get("location")).toBe("/");
      expect(res.headers.get("set-cookie")).toBeNull();
    }
    expect(m.capture).toHaveBeenCalledTimes(1);
  });

  it("the same link again keeps its first visit; another link takes over", async () => {
    const counted = markValue({ slug: "reddit", at: NOW, counted: true });
    expect((await open("reddit", counted)).headers.get("set-cookie")).toBeNull();
    expect((await open("youtube", counted)).headers.get("set-cookie")).toContain("youtube.");
  });
});
