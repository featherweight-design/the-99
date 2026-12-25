import { describe, expect, it } from "vitest";
import { parseFocus, parseStrategyKey } from "./focus";
import { focusForHash, focusKeys, toFocus } from "./focus-pick";

describe("parseStrategyKey", () => {
  it("accepts a theme, a fixed axis and a known creature type", () => {
    expect(parseStrategyKey("tokens")).toBe("tokens");
    expect(parseStrategyKey("evasion")).toBe("evasion");
    expect(parseStrategyKey("voltron")).toBe("voltron");
    expect(parseStrategyKey("typal:Elf")).toBe("typal:Elf");
    expect(parseStrategyKey("typal:Time Lord")).toBe("typal:Time Lord");
  });

  it("refuses anything the vocabulary does not name", () => {
    for (const v of ["typal:Equipment", "typal:elf", "ramp", "Tokens", "", "typal:", null, 3, ["tokens"]]) {
      expect(parseStrategyKey(v)).toBeNull();
    }
  });
});

describe("a focus of up to two strategies", () => {
  it("joins two in the order picked, and reads them back; one is the key alone", () => {
    expect(toFocus(["tokens"])).toBe("tokens");
    expect(toFocus([])).toBeNull();
    const two = toFocus(["typal:Elf", "tokens", "tokens"]);
    expect(focusKeys(two)).toEqual(["typal:Elf", "tokens"]);
    expect(focusKeys(null)).toEqual([]);
    expect(focusForHash(two!)).toBe(focusForHash(toFocus(["tokens", "typal:Elf"])!));
  });

  it("reads a stored focus by the vocabulary: a retired key is dropped, and none left is no focus", () => {
    expect(parseFocus("typal:Elf|tokens")).toBe("typal:Elf|tokens");
    expect(parseFocus("retiredTheme|tokens")).toBe("tokens");
    expect(parseFocus("retiredTheme")).toBeNull();
    expect(parseFocus(null)).toBeNull();
    expect(parseFocus("tokens|mill|lifegain")).toBe("tokens|mill");
  });
});
