import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const user = vi.hoisted(() => ({ id: "user_1" as string | null }));
const read = vi.hoisted(() => vi.fn());
const wait = vi.hoisted(() => ({ value: null as number | null }));

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: user.id }) }));
vi.mock("../../../lib/lore/yours", () => ({ readLoreYours: read }));
vi.mock("../../../lib/rate/observe", () => ({ enforceHit: vi.fn(async () => wait.value) }));

import { GET } from "./route";

const P = "11111111-1111-4111-8111-111111111111";
const get = (q: string) => GET(new NextRequest(`https://the99.test/api/lore-yours${q}`));

beforeEach(() => {
  user.id = "user_1";
  wait.value = null;
  read.mockReset();
});

describe("GET /api/lore-yours", () => {
  it("answers the session's reader only, never cached", async () => {
    read.mockResolvedValue({ copies: 2, decks: ["Spellslinger"], artistCards: 3 });
    const res = await get(`?printing=${P}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ copies: 2, decks: ["Spellslinger"], artistCards: 3 });
    expect(read).toHaveBeenCalledWith("user_1", P);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });

  it("refuses a signed-out request, a bad printing, an unknown printing and a rate-limited reader", async () => {
    user.id = null;
    expect((await get(`?printing=${P}`)).status).toBe(401);
    user.id = "user_1";
    expect((await get("?printing=nope")).status).toBe(404);
    read.mockResolvedValue(null);
    expect((await get(`?printing=${P}`)).status).toBe(404);
    wait.value = 12;
    expect((await get(`?printing=${P}`)).status).toBe(429);
  });
});
