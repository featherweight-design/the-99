import { beforeEach, describe, expect, it, vi } from "vitest";

const load = vi.hoisted(() => vi.fn());
const env = vi.hoisted(() => ({ value: { LORE_ENABLED: "true" } as Record<string, string> }));
const hit = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("../../lib/public/lore", () => ({ loadLoreIndex: load }));
vi.mock("../../lib/flags/snapshot", () => ({ resolveFlags: vi.fn(async () => env.value as unknown as NodeJS.ProcessEnv) }));
vi.mock("../../lib/rate/anon", () => ({ observeAnonymousHit: hit }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("../../components/lore/lore-index", () => ({ LoreIndexView: () => null }));

import LoreIndexRoute, { generateMetadata } from "./page";
import { loreCopy } from "../../lib/copy/lore";

beforeEach(() => {
  load.mockReset();
  hit.mockClear();
  env.value = { LORE_ENABLED: "true" };
});

describe("the /lore route", () => {
  it("answers 404 while the switch is off, reads nothing and names nothing", async () => {
    env.value = {};
    await expect(LoreIndexRoute()).rejects.toThrow("NOT_FOUND");
    expect(load).not.toHaveBeenCalled();
    expect(await generateMetadata()).toEqual({});
  });

  it("draws the index and counts the read while on", async () => {
    load.mockResolvedValue({ latest: null, arcs: [] });
    await LoreIndexRoute();
    expect(load).toHaveBeenCalledWith(expect.any(Date));
    expect(hit).toHaveBeenCalledTimes(1);
    expect((await generateMetadata()).title).toBe(loreCopy.indexTitle);
  });
});
