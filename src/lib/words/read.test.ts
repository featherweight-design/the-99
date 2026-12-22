import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));
vi.mock("../rate/observe", () => ({ enforceHit: vi.fn(async () => null) }));

import { creatureTypeOf, deckNamed, fold, lookupsOver, rawOf, readWords, wordsKey, type WordsCall } from "./read";
import type { Lookups } from "./rules";

const reply = { sets: [], keep: ["Sol Ring"], avoid: [], want: [], lands: "fewer" as const, themes: [], styles: [], pull: [] };
const usage = { inputTokens: 900, outputTokens: 120, cacheReadTokens: 0, cacheWriteTokens: 0 };
const okCall: WordsCall = async () => ({ ok: true, value: reply, usage });
const catalog = async (): Promise<Lookups> => lookupsOver([{ oracleId: "o-sol", name: "Sol Ring", colorIdentity: [], commanderLegal: true }], new Map(), new Set(["U"]));
const noLimit = async () => null;

describe("readWords", () => {
  it("reads the words as chips and bills the call", async () => {
    const out = await readWords("u", "Keep Sol Ring, and fewer lands please", ["c"], { allowed: true, call: okCall, catalog, limit: noLimit });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.read.chips.map((c) => c.label)).toEqual(["Keep Sol Ring", "Fewer lands"]);
    expect(out.read.wordsKey).toBe(wordsKey("Keep Sol Ring, and fewer lands please"));
    expect(out.billed).toMatchObject({ model: "claude-haiku-5-5", step: "words_read" });
  });

  it("makes no call for empty words, a closed gate, or a spent day", async () => {
    const call = vi.fn(okCall);
    expect(await readWords("u", "   ", [], { allowed: true, call, catalog, limit: noLimit })).toEqual({ ok: false, reason: "empty" });
    expect(await readWords("u", "fast", [], { allowed: false, call, catalog, limit: noLimit })).toEqual({ ok: false, reason: "off" });
    expect(await readWords("u", "fast", [], { allowed: true, call, catalog, limit: async () => 3600 })).toEqual({ ok: false, reason: "limit" });
    expect(call).not.toHaveBeenCalled();
  });

  it("answers failed, with the usage, when the call does not answer", async () => {
    const bad: WordsCall = async () => ({ ok: false, errorClass: "malformed", usage });
    const out = await readWords("u", "fast", [], { allowed: true, call: bad, catalog, limit: noLimit });
    expect(out).toMatchObject({ ok: false, reason: "failed", billed: { step: "words_read" } });
    const thrown: WordsCall = async () => { throw new Error("x"); };
    expect(await readWords("u", "fast", [], { allowed: true, call: thrown, catalog, limit: noLimit })).toEqual({ ok: false, reason: "failed" });
  });

  it("reads tags alone without a call", async () => {
    const call = vi.fn(okCall);
    const out = await readWords("u", "[[11111111-1111-1111-1111-111111111111|Sol Ring]]", [], {
      allowed: true, call, limit: noLimit,
      catalog: async () => lookupsOver([{ oracleId: "11111111-1111-1111-1111-111111111111", name: "Sol Ring", colorIdentity: [], commanderLegal: true }], new Map(), new Set()),
    });
    expect(call).not.toHaveBeenCalled();
    expect(out.ok && out.read.chips.map((c) => c.label)).toEqual(["Wants Sol Ring"]);
  });
});

describe("lookupsOver", () => {
  const sets = new Map([
    ["avatar", [
      { code: "tla", name: "Avatar: The Last Airbender", parentSetCode: null },
      { code: "tle", name: "Avatar: The Last Airbender Eternal", parentSetCode: "tla" },
    ]],
    ["core", Array.from({ length: 12 }, (_, i) => ({ code: `m${i}`, name: `Core Set ${i}`, parentSetCode: null }))],
  ]);
  const look = lookupsOver(
    [{ oracleId: "o-fire", name: "Fire // Ice", colorIdentity: ["R", "U"], commanderLegal: true }, { oracleId: "o-lim", name: "Lim-Dûl's Vault", colorIdentity: ["U", "B"], commanderLegal: true }],
    sets,
    new Set(["U", "R"]),
  );

  it("finds a card by its front face or without accents, and checks colours", () => {
    expect(look.card("fire")).toMatchObject({ oracleId: "o-fire", onIdentity: true });
    expect(look.card("Lim-Dul's Vault")).toMatchObject({ oracleId: "o-lim", onIdentity: false });
  });

  it("names a set by its shortest top-level name, and refuses a loose phrase", () => {
    expect(look.sets("Avatar")).toEqual({ codes: ["tla", "tle"], name: "Avatar: The Last Airbender" });
    expect(look.sets("core")).toBeNull();
    expect(look.sets("nothing")).toBeNull();
  });
});

describe("helpers", () => {
  it("folds accents and ligatures to what a player types", () => {
    expect(fold("Æther Vial")).toBe("aether vial");
    expect(fold("Lim-Dûl's  Vault")).toBe("lim-dul's vault");
    expect(fold("Jötun Grunt")).toBe("jotun grunt");
    expect(fold("áàâäãåāéèêëēíìîïīóòôöõōúùûüūýÿñçøđłš")).toMatch(/^[a-z]+$/);
  });

  it("hands the model the tags as their names", async () => {
    const call = vi.fn(okCall);
    await readWords("u", "No [[11111111-1111-1111-1111-111111111111|Sol Ring]] please", [], { allowed: true, call, catalog, limit: noLimit });
    expect(call.mock.calls[0][0].user).toContain("No Sol Ring please");
  });

  it("reads creature types from a phrase", () => {
    expect(creatureTypeOf("elves")).toBe("Elf");
    expect(creatureTypeOf("ninja tribal")).toBe("Ninja");
    expect(creatureTypeOf("elder dragons")).toBe("Dragon");
    expect(creatureTypeOf("go-wide token army")).toBeNull();
    expect(creatureTypeOf("no humans")).toBeNull();
    expect(creatureTypeOf("equipment and auras")).toBeNull();
  });

  it("folds a raw reply", () => {
    expect(rawOf({ ...reply, keep: ["Sol Ring", " sol  ring ", ""], lands: "none" })).toMatchObject({ keep: ["sol ring"], lands: null });
  });

  it("keys the trimmed words", () => {
    expect(wordsKey(" a  b ")).toBe(wordsKey("a b"));
    expect(wordsKey("a b")).not.toBe(wordsKey("a c"));
  });
});

describe("deckNamed", () => {
  const rows = [{ id: "a", name: "Elves" }, { id: "b", name: "Thranduil" }, { id: "c", name: "Goblins (old)" }, { id: "d", name: "Goblins (new)" }];
  it("finds the deck a phrase names, with or without my and deck", () => {
    expect(deckNamed("my Elves deck", rows)?.id).toBe("a");
    expect(deckNamed("elves", rows)?.id).toBe("a");
  });
  it("names none when two decks fit, or none does", () => {
    expect(deckNamed("Goblins", rows)).toBeNull();
    expect(deckNamed("Zombies", rows)).toBeNull();
  });
});

