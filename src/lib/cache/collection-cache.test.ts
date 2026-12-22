import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ on: true, stamp: 7 as number | null }));
vi.mock("./user-lists", () => ({ cacheForUser: vi.fn(async (_u: string, _k: string[], load: () => Promise<unknown>) => load()) }));
vi.mock("./user-data-stamp", () => ({ collectionStamp: vi.fn(async () => h.stamp) }));
vi.mock("./list-cache-flag", () => ({ listCacheEnabled: () => h.on }));
vi.mock("./code-key", () => ({ codeKey: (list: string) => `code:${list}` }));
vi.mock("../flags/request", () => ({ requestFlags: vi.fn(async () => ({})) }));

import { requestFlags } from "../flags/request";
import { cacheForCollection } from "./collection-cache";
import { collectionStamp } from "./user-data-stamp";
import { cacheForUser } from "./user-lists";

const DAY = 86_400;
const call = () => vi.mocked(cacheForUser).mock.calls[0];

describe("cacheForCollection", () => {
  beforeEach(() => {
    h.on = true;
    h.stamp = 7;
    vi.clearAllMocks();
  });

  // Untagged is the half that matters: every deck write clears the reader's tag, and the list has nothing of a deck in it.
  it("files the list under what the reader owns and its own code, without the tag a deck write clears", async () => {
    expect(await cacheForCollection("u1", "collection", ["manapool"], async () => "cards")).toBe("cards");
    expect(call()[1]).toEqual(["owned", "collection", "7", "manapool"]);
    expect(call()[3]).toEqual({ ceilingSeconds: DAY, code: "code:collection", tagged: false });
  });

  it("asks for another entry once the counter moves", async () => {
    await cacheForCollection("u1", "sets", [], async () => 1);
    h.stamp = 8;
    await cacheForCollection("u1", "sets", [], async () => 1);
    const [before, after] = vi.mocked(cacheForUser).mock.calls.map((c) => c[1]);
    expect(before).not.toEqual(after);
  });

  // The fallback must keep the tag and take no code: nothing in its key says what the reader owns.
  it.each([["the switch off", false, 7], ["the counter unreadable", true, null]] as const)("files it under the tag and the deployment with %s", async (_name, on, stamp) => {
    h.on = on;
    h.stamp = stamp;
    await cacheForCollection("u1", "sets", ["x"], async () => 1);
    expect(call()[1]).toEqual(["sets", "x"]);
    expect(call()[3]).toBeUndefined();
    if (!on) expect(collectionStamp).not.toHaveBeenCalled();
  });

  it("reads no request when the caller hands it the switches, as a warm inside after() must", async () => {
    await cacheForCollection("u1", "sets", [], async () => 1, {} as NodeJS.ProcessEnv);
    expect(requestFlags).not.toHaveBeenCalled();
  });
});
