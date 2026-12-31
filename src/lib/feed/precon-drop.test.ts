import { describe, expect, it } from "vitest";
import { preconDrop } from "./precon-drop";

const precon = { name: "Doom Prevails", edition: "regular", alertCents: 7000, quantity: 2, url: "https://manapool.com/x", file: "DP" };

describe("preconDrop", () => {
  it("reads the deck back, with no `was` when none was dearer and no count where the store gives none", () => {
    expect(preconDrop({ toCents: 6950, fromCents: 7938, precon })).toEqual({ name: "Doom Prevails", alertCents: 7000, toCents: 6950, fromCents: 7938, quantity: 2, url: precon.url, file: "DP" });
    expect(preconDrop({ toCents: 6950, precon: { ...precon, quantity: null, file: null } })).toMatchObject({ fromCents: null, quantity: null, file: null });
  });
  it("is null for a card's drop and for a deck that is not whole", () => {
    expect(preconDrop({ fromCents: 2, toCents: 1 })).toBeNull();
    expect(preconDrop(undefined)).toBeNull();
    for (const bad of [{ name: "" }, { edition: "gold" }, { alertCents: "70" }, { url: "javascript:alert(1)" }]) expect(preconDrop({ toCents: 1, precon: { ...precon, ...bad } })).toBeNull();
  });
});
