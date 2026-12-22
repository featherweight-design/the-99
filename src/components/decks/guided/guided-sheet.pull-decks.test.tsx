import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { GuidedSheet, type CommanderReadState } from "./guided-sheet";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import type { CarryIn } from "../../../lib/guided/carry-in";
import type { GuidedPicks } from "../../../lib/guided/run";
import type { PullDeck } from "../../../lib/guided/pull-deck-ids";
import type { WordsReadState } from "../../../lib/words/state";

const copy = guidedBuildCopy.sheet;
const carry: CarryIn = { strategyKey: null, bracket: 3, poolMode: "cap", budgetCents: null, kept: [], direction: "Take cards from my Elves deck", themes: [] };
const elves = "11111111-1111-4111-8111-111111111111";
const gods = "22222222-2222-4222-8222-222222222222";
const decks = (n: number): PullDeck[] => [{ id: elves, name: "Elves" }, { id: gods, name: "Gods" },
  ...Array.from({ length: Math.max(0, n - 2) }, (_, i) => ({ id: `3333333${i}-3333-4333-8333-333333333333`, name: `Deck ${i}` }))].slice(0, n);
const commanderRead = (pullDecks: PullDeck[]): CommanderReadState => ({
  at: "read",
  read: { themes: [{ label: "Elves", key: "elves", cardWord: null, target: 10, why: "x" }], notes: [] },
  pullDecks,
});
const pullRead: WordsReadState = {
  at: "read", removed: [],
  read: { wordsKey: "k", chips: [{ id: `pull:${elves}`, hard: true, rule: { kind: "pull", deckId: elves, name: "Elves" }, label: "Elves cards are free" }] },
};

function sheet(pullDecks: PullDeck[], opts: { read?: WordsReadState; onConfirm?: (p: GuidedPicks) => void } = {}) {
  render(<GuidedSheet commanderName="Thranduil" deckName="Elf" strategies={[] as never} carry={carry} extraKept={[]} keeps={[]} pending={false}
    onConfirm={opts.onConfirm ?? (() => {})} onClose={() => {}} commanderRead={commanderRead(pullDecks)} read={opts.read} />);
  fireEvent.click(screen.getByRole("button", { name: copy.next.bracket }));
  fireEvent.click(screen.getByRole("button", { name: copy.next.cards }));
}
const chip = (name: string) => screen.getByRole("switch", { name });
const confirm = () => fireEvent.click(screen.getByRole("button", { name: copy.confirm.press("Elves") }));

describe("Take cards from your decks? (Hugh, 2026-12-22)", () => {
  it("draws no box when no deck holds a card the build could take", () => {
    sheet([]);
    expect(screen.queryByText(copy.cards.pull.q)).toBeNull();
  });

  it("lists the decks, none selected, and hands the selected ones to the start", () => {
    const onConfirm = vi.fn();
    sheet(decks(2), { onConfirm });
    expect(screen.getByText(copy.cards.pull.line)).toBeTruthy();
    expect(chip("Elves").getAttribute("aria-checked")).toBe("false");
    fireEvent.click(chip("Gods"));
    expect(chip("Gods").getAttribute("aria-checked")).toBe("true");
    confirm();
    expect((onConfirm.mock.calls[0]![0] as GuidedPicks).pullDeckIds).toEqual([gods]);
  });

  it("arrives with a deck the words name selected, draws no read-back chip for it, and a clear wins", () => {
    const onConfirm = vi.fn();
    sheet(decks(2), { read: pullRead, onConfirm });
    expect(chip("Elves").getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByText("Elves cards are free")).toBeNull();
    fireEvent.click(chip("Elves"));
    confirm();
    expect((onConfirm.mock.calls[0]![0] as GuidedPicks).pullDeckIds).toEqual([]);
  });

  it("folds past six decks on a phone: five, then + N more, which shows the rest", () => {
    sheet(decks(8));
    const more = screen.getByRole("button", { name: copy.cards.pull.more(3) });
    expect(chip("Deck 3").className).toContain("hidden");
    fireEvent.click(more);
    expect(chip("Deck 3").className).not.toContain("hidden");
    expect(screen.queryByRole("button", { name: copy.cards.pull.more(3) })).toBeNull();
  });
});
