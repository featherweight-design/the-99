import { describe, expect, it, vi } from "vitest";
import type { BrowseCard, BrowseListCard } from "./browse";
import { attachComboPartners, markComboPartners } from "./browse-read";

const card = (oracleId: string): BrowseCard =>
  ({ oracleId, name: oracleId, typeLine: "Creature", quantity: 1 }) as unknown as BrowseCard;

const partner = (oracleId: string, name: string, otherPartners?: number) =>
  ({ partnerOracleId: oracleId, partnerName: name, otherPartners }) as never;

describe("attachComboPartners", () => {
  it("attaches the partner to the card that has one and nothing to the rest", async () => {
    const read = vi.fn().mockResolvedValue(new Map([["a", partner("z", "Demonic Consultation")]]));
    const cards = [card("a"), card("b")];
    await attachComboPartners("u-1", cards, read);

    expect(cards[0].comboPartner).toEqual({ oracleId: "z", name: "Demonic Consultation" });
    expect(cards[1].comboPartner).toBeUndefined();
  });

  // THE ONLY PLUMBING that carries `otherPartners` from the query to the card — and the
  // marker's tooltip counts it. The near-miss cases prove the figure and the `ComboMark`
  // cases prove the sentence; both bypass this handoff, so deleting it left every one of
  // them green while every tooltip said `You own both` over a card with four partners.
  it("carries the count of other partners through to the card", async () => {
    const read = vi.fn().mockResolvedValue(
      new Map([["a", partner("z", "Demonic Consultation", 3)]]),
    );
    const cards = [card("a")];
    await attachComboPartners("u-1", cards, read);
    expect(cards[0].comboOtherPartners).toBe(3);
  });

  // OMITTED AT ZERO rather than sent as 0: the tooltip's plain sentence is the one a lone
  // partner gets, and an explicit 0 would spend payload to say what absence already says.
  it("omits the count when there are no others", async () => {
    const read = vi.fn().mockResolvedValue(
      new Map([["a", partner("z", "Demonic Consultation", 0)]]),
    );
    const cards = [card("a")];
    await attachComboPartners("u-1", cards, read);
    expect(cards[0].comboPartner).toBeTruthy();
    expect("comboOtherPartners" in cards[0]).toBe(false);
  });

  it("asks about the batch's cards alone", async () => {
    const read = vi.fn().mockResolvedValue(new Map());
    await attachComboPartners("u-1", [card("a")], read);
    expect(read).toHaveBeenCalledWith({ userId: "u-1", oracleIds: ["a"] });
  });

  // DEGRADES TO SILENCE. A failed read leaves every card without a clause, which is exactly
  // what the absence of a combo looks like — and a list that refused to draw because
  // Spellbook was unreachable would be worse than one that says less.
  it("returns the cards unchanged when the read fails", async () => {
    const read = vi.fn().mockRejectedValue(new Error("down"));
    const cards = [card("a")];
    await expect(attachComboPartners("u-1", cards, read)).resolves.toBe(cards);
    expect(cards[0].comboPartner).toBeUndefined();
  });

  it("does not ask at all for an empty list", async () => {
    const read = vi.fn();
    await attachComboPartners("u-1", [], read);
    expect(read).not.toHaveBeenCalled();
  });
});

// The whole list's marks, drawn after the cache from the saved pairs and the decks as they are now.
describe("markComboPartners", () => {
  const listed = (oracleId: string) => ({ oracleId, name: oracleId }) as unknown as BrowseListCard;
  const rows = [{ variant_id: "v1", popularity: 1, present_id: "a", missing_id: "z", missing_name: "Demonic Consultation" }];

  it("names the partner and its others on the card, by name alone as the list ships it", async () => {
    const cards = [listed("a"), listed("b")];
    const read = vi.fn().mockResolvedValue(new Map([["a", partner("z", "Demonic Consultation", 2)]]));
    await markComboPartners("u-1", cards, rows, read);
    expect(read).toHaveBeenCalledWith("u-1", rows);
    expect(cards[0]).toEqual({ oracleId: "a", name: "a", comboPartner: { name: "Demonic Consultation" }, comboOtherPartners: 2 });
    expect(cards[1]).toEqual({ oracleId: "b", name: "b" });
  });

  it("reads no deck for a reader who owns no pair", async () => {
    const read = vi.fn();
    await markComboPartners("u-1", [listed("a")], [], read);
    expect(read).not.toHaveBeenCalled();
  });

  it("leaves the list as it was when the decks cannot be read", async () => {
    const cards = [listed("a")];
    await markComboPartners("u-1", cards, rows, vi.fn().mockRejectedValue(new Error("down")));
    expect(cards).toEqual([{ oracleId: "a", name: "a" }]);
  });
});
