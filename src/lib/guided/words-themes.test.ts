import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));

import { wordsThemeTypes } from "./run";
import { wordsKey } from "../words/read";

const words = "An elf deck that goes wide";
const chip = (id: string, type?: string) => ({ id, hard: false, label: id, rule: { kind: "theme", text: id, ...(type ? { type } : {}) } });

describe("wordsThemeTypes", () => {
  it("takes the theme chips' catalog types the player left on, when the read is of these words", () => {
    const read = { wordsKey: wordsKey(words), chips: [chip("t1", "Elf"), chip("t2", "Wolf"), chip("t3", "Not A Type"), chip("t4")] };
    expect(wordsThemeTypes({ read, removed: ["t2"] }, words)).toEqual(["Elf"]);
    expect(wordsThemeTypes({ read, removed: [] }, `  ${words} `)).toEqual(["Elf", "Wolf"]);
  });

  it("is null for a read of other words, or a shape that is not a read", () => {
    const read = { wordsKey: wordsKey("something else"), chips: [chip("t1", "Elf")] };
    expect(wordsThemeTypes({ read, removed: [] }, words)).toBeNull();
    expect(wordsThemeTypes(null, words)).toBeNull();
    expect(wordsThemeTypes({ read: { wordsKey: wordsKey(words), chips: "x" }, removed: [] }, words)).toBeNull();
    expect(wordsThemeTypes({ read: { wordsKey: wordsKey(words), chips: [] }, removed: [1] }, words)).toBeNull();
  });
});
