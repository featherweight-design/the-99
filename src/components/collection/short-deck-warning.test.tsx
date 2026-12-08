import { fireEvent, render, screen } from "@testing-library/react";
import { bandName } from "../decks/deck-box";
import { describe, expect, it, vi } from "vitest";
import type { ShortDeck } from "../../lib/collection/write";
import { groupShortDecks, ShortDeckWarning } from "./short-deck-warning";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { gotItCopy } from "../../lib/copy/i-got-it";

const line = (deckId: string, oracleId: string, short: number): ShortDeck => ({
  deckId,
  deckName: `Deck ${deckId}`,
  oracleId,
  cardName: `Card ${oracleId}`,
  short,
});

const draw = (decks: ShortDeck[], extra: Partial<React.ComponentProps<typeof ShortDeckWarning>> = {}) =>
  render(<ShortDeckWarning titleId="t" decks={decks} pending={false} onCancel={vi.fn()} onConfirm={vi.fn()} {...extra} />);

describe("groupShortDecks", () => {
  it("makes one row per deck, most short first, keeping the server's order on a tie", () => {
    const rows = groupShortDecks([line("a", "x", 1), line("b", "x", 3), line("c", "x", 1), line("a", "y", 1)]);
    expect(rows.map((r) => [r.deckId, r.short])).toEqual([["b", 3], ["a", 2], ["c", 1]]);
  });
});

describe("ShortDeckWarning", () => {
  it("words I got it's toast Undo with its own verb, Cancel still focused", () => {
    draw([line("a", "x", 1)], { source: "undo" });
    expect(screen.getByRole("heading", { name: "Undoing leaves a deck short" })).toBeTruthy();
    expect(screen.getByRole("button", { name: gotItCopy.shortWarning.confirmUndo })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });

  it("focuses Cancel, and the confirm is the elevated secondary rather than the accent or red", () => {
    draw([line("a", "x", 1)]);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    const confirm = screen.getByRole("button", { name: collectionEditCopy.shortWarning.confirmReplace });
    expect(confirm.className).toContain("--elevated");
    expect(confirm.className).not.toMatch(/accent|danger/);
  });

  it("names each deck as plain text, never a link out of the app (#2982), apart from the row's expand control", () => {
    draw([line("a", "x", 1), line("a", "y", 2)]);
    expect(screen.queryByRole("link", { name: "Deck a" })).toBeNull();
    expect(screen.getByText("Deck a").closest("a")).toBeNull();
    expect(screen.getByRole("button", { name: "2 cards short" })).not.toContainElement(screen.getByText("Deck a"));
  });

  it("one card: each row reads `short N`", () => {
    draw([line("a", "x", 2), line("b", "x", 1)]);
    expect(screen.getByText("short 2")).toBeTruthy();
    expect(screen.getByText(collectionEditCopy.shortWarning.chooser.short)).toBeTruthy();
  });

  it("several cards: rows read `N cards short` and open onto their cards", () => {
    draw([line("a", "x", 1), line("a", "y", 2), line("b", "x", 1), line("b", "z", 1)]);
    expect(screen.getAllByText("2 cards short")).toHaveLength(2);
    expect(screen.queryByText("Card y")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "2 cards short" })[0]);
    expect(screen.getByText("Card y")).toBeTruthy();
    expect(screen.getByText("short 2")).toBeTruthy();
  });

  it("several cards: a deck short on only one of them still opens onto that card", () => {
    draw([line("a", "x", 1), line("a", "y", 2), line("b", "x", 1)]);
    const one = screen.getByRole("button", { name: collectionEditCopy.shortWarning.figureMany(1) });
    fireEvent.click(one);
    expect(screen.getByText("Card x", { selector: "li span" })).toBeTruthy();
  });

  it("takes focus back for a redrawn answer", () => {
    const { rerender } = draw([line("a", "x", 1)]);
    (document.activeElement as HTMLElement).blur();
    rerender(<ShortDeckWarning titleId="t" decks={[line("a", "x", 1), line("b", "x", 1)]} pending={false} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });

  it("names three decks and counts the rest behind `and N more`, which opens inline", () => {
    draw(["a", "b", "c", "d", "e"].map((id, i) => line(id, "x", 5 - i)));
    expect(screen.getByRole("heading", { name: "Replacing leaves 5 decks short" })).toBeTruthy();
    expect(screen.queryByText("Deck d")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "and 2 more decks" }));
    expect(screen.getByText("Deck d")).toBeTruthy();
    expect(screen.getByText("Deck e")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /more decks/ })).toBeNull();
  });

  it("pending: Cancel is held, the confirm waits and keeps its label", () => {
    draw([line("a", "x", 1)], { pending: true });
    const confirm = screen.getByRole("button", { name: collectionEditCopy.shortWarning.confirmReplace });
    expect(confirm).toHaveAttribute("aria-busy", "true");
    expect(confirm).toHaveAttribute("aria-disabled", "true");
    expect(confirm).not.toBeDisabled();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(cancel).toHaveAttribute("aria-disabled", "true");
    expect(cancel).not.toBeDisabled();
  });

  it("`and N more` hands focus to the first row it reveals", () => {
    draw(["a", "b", "c", "d", "e"].map((id, i) => line(id, "x", 5 - i)));
    fireEvent.click(screen.getByRole("button", { name: "and 2 more decks" }));
    expect(document.activeElement).toBe(screen.getByText("Deck d"));
  });

  it("embedded: the decks under their own heading, with no title, body or buttons", () => {
    render(<ShortDeckWarning variant="embedded" decks={[line("a", "x", 2), line("b", "x", 1)]} pending={false} />);
    expect(screen.getByRole("heading", { name: bandName("Decks that will read short · 2") })).toBeTruthy();
    expect(screen.getByText("Deck a")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(screen.queryByRole("button", { name: collectionEditCopy.shortWarning.confirmReplace })).toBeNull();
    expect(screen.queryByText(/Nothing about these decks changes/)).toBeNull();
  });


  describe("facts and the reason line (#2983 R2)", () => {
    const facts = (extra: Partial<NonNullable<ShortDeck["facts"]>> = {}) => ({ listed: 1, since: Date.UTC(2026, 9, 1, 12), keepers: ["Deck k"], left: 2, ...extra });
    const withFacts = (deckId: string, f = facts()): ShortDeck => ({ ...line(deckId, "x", 1), facts: f });

    it("a one-card row says what the deck lists and when it committed, with nothing to open", () => {
      draw([withFacts("a")]);
      expect(screen.getByText("lists 1 · committed it Oct 1")).toBeTruthy();
    });

    it("with two or more copies left it says who keeps them and where to give one instead", () => {
      draw([withFacts("a")], { source: "remove", cardName: "Sol Ring" });
      expect(screen.getByText(/Deck k committed it first, so they keep the 2 copies left\. To give one to Deck a instead, tap Change under In your decks on/)).toBeTruthy();
    });

    it("an Undo says the short deck committed the card after the keeper", () => {
      draw([withFacts("a", facts({ left: 1 }))], { source: "undo", cardName: "Sol Ring" });
      expect(screen.getByText(/Deck a goes short because it committed .* after Deck k\. To change that, tap Change under In your decks on/)).toBeTruthy();
    });

    it("draws no reason when no deck keeps a copy ahead of it, and an undated deck reads only what it lists", () => {
      draw([withFacts("a", facts({ keepers: [], since: null }))], { source: "remove", cardName: "Sol Ring" });
      expect(screen.queryByText(/committed it first/)).toBeNull();
      expect(screen.getByText("lists 1")).toBeTruthy();
    });
  });
});
