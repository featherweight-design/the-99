import { describe, expect, it, vi } from "vitest";

vi.mock("../../../db", () => ({ db: {} }));

import { cachedCommanderRead, commanderReadKey } from "./read-cache";
import type { CommanderRead } from "./commander-read";

const usage = { inputTokens: 100, outputTokens: 50, cacheReadTokens: 0, cacheWriteTokens: 0 };
const heads = [{ oracleId: "b", name: "B", manaCost: "{G}", typeLine: "Legendary Creature", oracleText: "x" }, { oracleId: "a", name: "A", manaCost: null, typeLine: "Legendary Creature", oracleText: null }];
const offered = [{ key: "tokens", label: "Tokens" }, { key: "elves", label: "Elves" }];
const reply = { themes: [{ label: "Elves", key: "elves", cardWord: "Elf", target: 20, why: "w" }], notes: ["n"] };

describe("commanderReadKey", () => {
  it("is the same for the same commanders and offers in any order, and differs when either changes", () => {
    expect(commanderReadKey(["a", "b"], offered)).toBe(commanderReadKey(["b", "a"], [...offered].reverse()));
    expect(commanderReadKey(["a"], offered)).not.toBe(commanderReadKey(["a", "b"], offered));
    expect(commanderReadKey(["a"], offered)).not.toBe(commanderReadKey(["a"], offered.slice(1)));
  });
});

describe("cachedCommanderRead", () => {
  it("answers from the cache with no call", async () => {
    const hit: CommanderRead = { themes: [], notes: ["cached"] };
    const call = vi.fn();
    expect(await cachedCommanderRead(heads, offered, call, "m", { load: async () => hit })).toEqual({ read: hit, billed: null, cached: true });
    expect(call).not.toHaveBeenCalled();
  });

  it("calls on a miss, bills it, and saves a read that names a theme", async () => {
    const save = vi.fn(async () => undefined);
    const got = await cachedCommanderRead(heads, offered, async () => ({ ok: true, usage, value: reply }), "m", { load: async () => null, save });
    expect(got?.cached).toBe(false);
    expect(got?.billed).toMatchObject({ model: "m", step: "read" });
    expect(got?.read.themes[0]).toMatchObject({ label: "Elves", key: "elves" });
    expect(save).toHaveBeenCalledWith(commanderReadKey(["a", "b"], offered), got?.read, "m");
  });

  it("makes no call when the gate says no, and throws with the bill when the call fails", async () => {
    const call = vi.fn(async () => ({ ok: false as const, errorClass: "timeout" as const, usage }));
    expect(await cachedCommanderRead(heads, offered, call, "m", { load: async () => null, mayCall: async () => false })).toBeNull();
    expect(call).not.toHaveBeenCalled();
    await expect(cachedCommanderRead(heads, offered, call, "m", { load: async () => null })).rejects.toMatchObject({ billed: { model: "m" } });
  });

  it("never caches an empty read", async () => {
    const save = vi.fn(async () => undefined);
    await cachedCommanderRead(heads, offered, async () => ({ ok: true, usage, value: { themes: [], notes: [] } }), "m", { load: async () => null, save });
    expect(save).not.toHaveBeenCalled();
  });
});
