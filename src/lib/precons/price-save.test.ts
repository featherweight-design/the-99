import { describe, expect, it } from "vitest";
import type { SealedOffer } from "../stores/sealed";
import { preconPriceRows } from "./price-save";

const decks = [{ setCode: "MSC", name: "Doom Prevails" }, { setCode: "SLD", name: "Everyone's Invited" }];
const offer = (name: string, over: Partial<SealedOffer> = {}): SealedOffer => ({ name, setCode: null, tcgplayerProductId: null, priceCents: 5000, marketCents: null, quantity: 3, url: "https://x.test/1", ...over });

describe("preconPriceRows", () => {
  it("keeps one row per deck and edition: for sale before sold out, then the cheaper", () => {
    const rows = preconPriceRows([
      offer("Commander Deck Doom Prevails", { priceCents: 4000, quantity: 0 }), offer("Commander Deck Doom Prevails", { priceCents: 6000 }),
      offer("Commander Deck - Doom Prevails", { priceCents: 5500 }), offer("Commander Deck Doom Prevails Collector's Edition", { priceCents: 13000 }), offer("Doom Prevails Case"),
    ], decks);
    expect(rows.map((r) => [r.deckKey, r.edition, r.priceCents])).toEqual([["MSC:doomprevails", "regular", 5500], ["MSC:doomprevails", "collector", 13000]]);
  });
  it("knows a product the store words its own way by its id", () => {
    const odd = offer("Secret Lair Commander Deck: Party", { tcgplayerProductId: 7 });
    expect(preconPriceRows([odd], decks)).toEqual([]);
    expect(preconPriceRows([odd], decks, new Map([[7, { key: "SLD:everyonesinvited", edition: "regular" }]]))).toHaveLength(1);
  });
});
