import { describe, expect, it, vi } from "vitest";

vi.mock("../../../db", () => ({ db: {} }));

import { cachedCommanderRead, commanderReadKey, keysFor } from "./read-cache";
import type { CommanderRead } from "./commander-read";

const usage = { inputTokens: 100, outputTokens: 50, cacheReadTokens: 0, cacheWriteTokens: 0 };
const heads = [{ oracleId: "b", name: "B", manaCost: "{G}", typeLine: "Legendary Creature", oracleText: "x" }, { oracleId: "a", name: "A", manaCost: null, typeLine: "Legendary Creature", oracleText: null }];
const offered = [{ key: "tokens", label: "Tokens" }, { key: "elves", label: "Elves" }];
const reply = { themes: [{ label: "Elves", key: "elves", cardWord: "Elf", target: 20, why: "w" }], notes: ["n"] };

describe("commanderReadKey", () => {
  it("is the same for the same commanders in any order, and differs when they change", () => {
    expect(commanderReadKey(["a", "b"])).toBe(commanderReadKey(["b", "a"]));
    expect(commanderReadKey(["a"])).not.toBe(commanderReadKey(["a", "b"]));
  });
});

describe("keysFor", () => {
  it("makes a theme whose strategy this reader is not offered a plain chip", () => {
    const read: CommanderRead = { themes: [{ label: "Elves", key: "elves", cardWord: "Elf", target: 20, why: "" }, { label: "Tokens", key: "tokens", cardWord: null, target: 8, why: "" }], notes: [] };
    expect(keysFor(read, [{ key: "tokens", label: "Tokens" }]).themes.map((t) => t.key)).toEqual([null, "tokens"]);
  });
});

describe("cachedCommanderRead", () => {
  it("answers from the cache with no call, its keys held to this reader's offers", async () => {
    const hit: CommanderRead = { themes: [{ label: "Ninjas", key: "ninjas", cardWord: "Ninja", target: 15, why: "" }], notes: ["cached"] };
    const call = vi.fn();
    expect(await cachedCommanderRead(heads, offered, call, "m", { load: async () => hit })).toEqual({ read: { ...hit, themes: [{ ...hit.themes[0], key: null }] }, billed: null, cached: true });
    expect(call).not.toHaveBeenCalled();
  });

  it("calls on a miss, bills it, and saves a read that names a theme", async () => {
    const save = vi.fn(async () => undefined);
    const got = await cachedCommanderRead(heads, offered, async () => ({ ok: true, usage, value: reply }), "m", { load: async () => null, save });
    expect(got?.cached).toBe(false);
    expect(got?.billed).toMatchObject({ model: "m", step: "read" });
    expect(got?.read.themes[0]).toMatchObject({ label: "Elves", key: "elves" });
    expect(save).toHaveBeenCalledWith(commanderReadKey(["a", "b"]), got?.read, "m");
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
