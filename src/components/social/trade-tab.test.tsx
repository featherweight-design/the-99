// @vitest-environment jsdom
// The trade box's feet (friend trades PR 5): their offer with a card gone draws Yes but holds it, while No and
// Counter stay pressable; Counter's accessible name says whose offer it counters; and the traded day is the
// calendar day of the reader's zone.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tradeCopy } from "../../lib/copy/trades";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import { sparesSearchCopy } from "../../lib/copy/social";
import { tradeDay } from "../../lib/social/when";
import { TradeBox, type BoxCard, type TradeBoxProps } from "./trade-tab";

const COLIN = named("Colin");
const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b1";

const box = (over: Partial<TradeBoxProps> = {}): TradeBoxProps => ({
  friend: COLIN,
  state: "look",
  fromThem: [{ oracleId: A, name: "Arcane Signet", imageUri: null, typeLine: "Artifact", gone: true }],
  fromYou: [{ oracleId: B, name: "Brainstorm", imageUri: null, typeLine: "Instant" }],
  prices: { store: "manapool", cents: {}, dated: null },
  daysLeft: 9,
  busy: null,
  onAnswer: vi.fn(),
  onCounter: vi.fn(),
  ...over,
});

afterEach(cleanup);

describe("TradeBox", () => {
  it("holds Yes on their offer with a card gone, and leaves No and Counter pressable", () => {
    render(<TradeBox {...box()} />);
    expect(screen.getByTestId("spare-yes")).toBeDisabled();
    expect(screen.getByTestId("spare-no")).toBeEnabled();
    expect(screen.getByTestId("trade-counter")).toBeEnabled();
  });

  it("names whose offer Counter counters", () => {
    render(<TradeBox {...box({ state: "theirs", fromThem: [{ oracleId: A, name: "Arcane Signet", imageUri: null, typeLine: "Artifact" }] })} />);
    expect(screen.getByTestId("trade-counter")).toHaveAttribute("aria-label", plain(tradeCopy.counterAria(COLIN)));
  });
});

describe("the send press", () => {
  const draft = { state: "draft" as const, fromThem: [{ oracleId: A, name: "Arcane Signet", imageUri: null, typeLine: "Artifact" }], onSend: vi.fn() };
  it("says it is sending while the offer is on its way", () => {
    const { rerender } = render(<TradeBox {...box(draft)} />);
    expect(screen.getByTestId("trade-send")).toHaveAccessibleName(tradeCopy.send);
    rerender(<TradeBox {...box({ ...draft, busy: "send" })} />);
    expect(screen.getByTestId("trade-send")).toHaveAccessibleName(tradeCopy.sending);
    expect(screen.getByTestId("trade-send")).toHaveAttribute("aria-busy", "true");
  });
});

describe("the composing box holds one shape (addendum B1 to B3)", () => {
  it("draws the total and the store line with no card on either side", () => {
    render(<TradeBox {...box({ state: "draft", fromThem: [], fromYou: [], prices: { store: "manapool", cents: {}, dated: { when: "Friday", behind: false } } })} />);
    expect(screen.getAllByTestId("trade-total").map((e) => e.textContent)).toEqual(["$0.00", "$0.00"]);
    expect(screen.getByTestId("trade-store").textContent).not.toBe("");
  });

  it("gives each side's tab its total once the box is only being looked at, an empty one too", () => {
    render(<TradeBox {...box({ state: "look", fromThem: [], fromYou: [] })} />);
    expect(screen.getAllByTestId("trade-total").map((e) => e.textContent)).toEqual(["$0.00", "$0.00"]);
  });
});

describe("the picker's copy", () => {
  it("puts thousands separators in the result line", () => {
    expect(sparesSearchCopy.result(38, 2926)).toContain("2,926");
  });

  it("names the hidden picked cards, one or many", () => {
    expect(tradeCopy.pick.hidden(["Ghalta"])).toBe("Not shown here: Ghalta, in the trade above.");
    expect(tradeCopy.pick.hidden(["A", "B"])).toBe("Not shown here: 2 cards in the trade above.");
  });

  it("speaks the price in Add's name when there is one", () => {
    expect(tradeCopy.addAria("Ghalta", "$14.50")).toBe("Add Ghalta, $14.50 to the trade");
    expect(tradeCopy.addAria("Ghalta")).toBe("Add Ghalta to the trade");
  });
});

describe("tradeDay", () => {
  it("is the calendar day in the zone asked for", () => {
    const late = new Date("2026-11-27T03:00:00Z");
    expect(tradeDay(late, "UTC")).toBe("Nov 27");
    expect(tradeDay(late, "America/Los_Angeles")).toBe("Nov 26");
  });
});

const many = (n: number, over: Partial<BoxCard> = {}): BoxCard[] =>
  Array.from({ length: n }, (_, i) => ({ oracleId: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, name: `Card ${i}`, imageUri: null, typeLine: "Creature", ...over }));

describe("many cards on one side (addendum many-cards)", () => {
  it("keeps whole cards and ends the row in a +N tile, with no sideways scroll", () => {
    render(<TradeBox {...box({ state: "draft", fromThem: many(15) })} />);
    const row = within(screen.getByTestId("trade-side-them")).getByTestId("trade-card-row");
    expect(row.className).not.toContain("overflow");
    const tile = within(row).getByTestId("trade-more");
    expect(tile.textContent).toContain(tradeCopy.moreTile(14));
    expect(tile).toHaveAttribute("aria-expanded", "false");
    expect(tile).toHaveAttribute("aria-label", plain(tradeCopy.showAll.them(15, COLIN)));
    expect(within(row).getAllByTestId("trade-card")).toHaveLength(1);
  });

  it("draws no tile when the cards fit", () => {
    render(<TradeBox {...box({ state: "draft", fromThem: many(2) })} />);
    expect(screen.queryByTestId("trade-more")).toBeNull();
  });

  it("opens the pressed side's list and the other's under the cells, and Show fewer closes both", () => {
    render(<TradeBox {...box({ state: "draft", fromThem: many(15), fromYou: many(9) })} />);
    const [them, you] = screen.getAllByTestId("trade-more");
    fireEvent.click(them);
    expect(them).toHaveAttribute("aria-expanded", "true");
    // The pressed side's list, then the other's: one press shows the whole trade.
    const lists = screen.getAllByTestId("trade-list");
    expect(them).toHaveAttribute("aria-controls", lists[0].id);
    expect(lists[0].textContent).toContain(plain(tradeCopy.listHead.them(15, COLIN)));
    expect(lists[1].textContent).toContain(tradeCopy.listHead.you(9));
    expect(screen.getAllByTestId("trade-list-row")).toHaveLength(24);
    fireEvent.click(you);
    expect(screen.getAllByTestId("trade-list")).toHaveLength(2);
    expect(screen.getAllByTestId("trade-list")[0].textContent).toContain(tradeCopy.listHead.you(9));
    fireEvent.click(screen.getByTestId("trade-list-close"));
    expect(screen.queryByTestId("trade-list")).toBeNull();
  });

  it("names the type line and the price in a row, and nothing for an unpriced card", () => {
    const cards = many(3);
    render(<TradeBox {...box({ state: "draft", fromThem: cards, fromYou: [], prices: { store: "manapool", cents: { [cards[0].oracleId]: 1450 }, dated: null } })} />);
    fireEvent.click(screen.getByTestId("trade-more"));
    const [first, second] = screen.getAllByTestId("trade-list-row");
    expect(first.textContent).toContain("Creature");
    expect(first.textContent).toContain("$14.50");
    expect(second.textContent).not.toContain("$");
  });

  it("offers × only while composing, never on the agreed card or a taken-out one", () => {
    const onRemove = vi.fn();
    const cards = [...many(4), { ...many(1)[0], oracleId: "agreed", name: "Agreed", agreed: true }, { ...many(1)[0], oracleId: "out", name: "Out", change: "removed" as const }];
    const { rerender } = render(<TradeBox {...box({ state: "counterDraft", fromYou: cards, onRemove })} />);
    fireEvent.click(screen.getAllByTestId("trade-more")[0]);
    // The other side's one card can come out as well.
    expect(screen.getAllByTestId("trade-remove")).toHaveLength(5);
    fireEvent.click(screen.getAllByTestId("trade-remove")[0]);
    expect(onRemove).toHaveBeenCalledWith("you", cards[0].oracleId);
    rerender(<TradeBox {...box({ state: "theirs", fromYou: cards, onRemove })} />);
    expect(screen.queryByTestId("trade-remove")).toBeNull();
  });

  it("draws a taken-out card out (K8 O1): dashed edge, never translucent", () => {
    const cards = [{ ...many(1)[0], oracleId: "out", name: "Out", change: "removed" as const }];
    const { container } = render(<TradeBox {...box({ state: "draft", fromYou: cards })} />);
    expect(container.innerHTML).toContain("border-[color:var(--border-dashed)]");
    expect(container.innerHTML).not.toMatch(/opacity-50/);
  });

  it("closes the list when its side empties", () => {
    const { rerender } = render(<TradeBox {...box({ state: "draft", fromThem: many(5), fromYou: [], onRemove: vi.fn() })} />);
    fireEvent.click(screen.getByTestId("trade-more"));
    expect(screen.getByTestId("trade-list")).toBeInTheDocument();
    rerender(<TradeBox {...box({ state: "draft", fromThem: [], onRemove: vi.fn() })} />);
    expect(screen.queryByTestId("trade-list")).toBeNull();
  });

  // A composing box whose picks live in state, so a × really takes the card out.
  function Composing({ n }: { n: number }) {
    const [cards, setCards] = useState(() => many(n));
    return <TradeBox {...box({ state: "draft", fromThem: cards, fromYou: [], onRemove: (_side, id) => setCards((c) => c.filter((x) => x.oracleId !== id)) })} />;
  }
  const focusedTakeOut = () => (document.activeElement as HTMLElement | null)?.getAttribute("aria-label");

  it("hands focus to the next card's × after a take-out, and to the previous one from the last", async () => {
    render(<Composing n={6} />);
    fireEvent.click(screen.getByTestId("trade-more"));
    fireEvent.click(screen.getAllByTestId("trade-remove")[1]);
    await waitFor(() => expect(focusedTakeOut()).toBe(tradeCopy.takeOutAria("Card 2")));
    const last = screen.getAllByTestId("trade-remove");
    fireEvent.click(last[last.length - 1]);
    await waitFor(() => expect(focusedTakeOut()).toBe(tradeCopy.takeOutAria("Card 4")));
  });

  it("closes the list with its tile, keeps aria-expanded true until then, and lands focus on the sides", async () => {
    render(<Composing n={3} />);
    const tile = screen.getByTestId("trade-more");
    fireEvent.click(tile);
    expect(screen.getByTestId("trade-more")).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getAllByTestId("trade-remove")[0]);
    expect(screen.queryByTestId("trade-more")).toBeNull();
    expect(screen.queryByTestId("trade-list")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("trade-sides")));
  });

  it("keeps the card from shrinking in a flex row (C0)", () => {
    render(<TradeBox {...box({ state: "draft", fromThem: many(1) })} />);
    const cards = screen.getAllByTestId("trade-card");
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) expect(card.className).toContain("flex-none");
  });
});

const print = (setCode: string, finish: "nonfoil" | "foil" = "nonfoil") => ({ setCode, setName: setCode.toUpperCase(), number: "5", finish });

describe("a settled trade's two sides (trade cards T1 to T3)", () => {
  const tab = (side: "them" | "you") => screen.getByTestId(`trade-side-${side}`);
  const drawn = () => screen.getAllByTestId("trade-card").length;

  it("draws one side's cards whole, and its tab opens the other's", () => {
    render(<TradeBox {...box({ state: "theirs", fromThem: many(15), fromYou: many(9) })} />);
    expect(screen.queryByTestId("trade-more")).toBeNull();
    expect(tab("them")).toHaveAttribute("aria-selected", "true");
    expect(drawn()).toBe(15);
    fireEvent.click(tab("you"));
    expect(tab("you")).toHaveAttribute("aria-selected", "true");
    expect(tab("you")).toHaveAttribute("aria-controls", screen.getByTestId("trade-cards-you").id);
    expect(screen.queryByTestId("trade-cards-them")).toBeNull();
    expect(drawn()).toBe(9);
  });

  it("opens on the reader's own cards once agreed, and on the side with a card that is gone", () => {
    render(<TradeBox {...box({ state: "accepted", fromThem: many(2), fromYou: many(3) })} />);
    expect(screen.getByTestId("trade-cards-you")).toBeInTheDocument();
    cleanup();
    render(<TradeBox {...box({ state: "look", fromThem: many(2), fromYou: many(3, { gone: true }) })} />);
    expect(screen.getByTestId("trade-cards-you")).toBeInTheDocument();
  });

  it("moves between the tabs on the arrow keys", () => {
    render(<TradeBox {...box({ state: "theirs", fromThem: many(2), fromYou: many(3) })} />);
    fireEvent.keyDown(tab("them"), { key: "ArrowRight" });
    expect(tab("you")).toHaveAttribute("aria-selected", "true");
  });

  it("names the printing under its card, and counts its own price over the card's", () => {
    const [a, b] = many(2);
    render(<TradeBox {...box({ state: "theirs", fromThem: [{ ...a, print: print("cmm"), cents: 900 }, b], prices: { store: "manapool", cents: { [a.oracleId]: 100, [b.oracleId]: 50 }, dated: null } })} />);
    expect(screen.getByTestId("trade-cards-them").textContent).toContain(tradeCopy.confirm.printingShort("cmm", "5"));
    expect(screen.getAllByTestId("trade-total")[0].textContent).toBe("$9.50");
  });
});

describe("Needs a look, in the warning color", () => {
  const gone = { oracleId: A, name: "Arcane Signet", imageUri: null, typeLine: "Artifact", gone: true } as const;
  const line = () => screen.getByTestId("trade-look-line");

  it("says when the friend has another printing to spare, and when they have none", () => {
    render(<TradeBox {...box({ fromThem: [{ ...gone, another: true }] })} />);
    expect(line().textContent).toContain(plain(tradeCopy.printing.lookLine("Arcane Signet", COLIN)));
    expect(line().className).toContain("--warning");
    cleanup();
    render(<TradeBox {...box({ fromThem: [gone] })} />);
    expect(line().textContent).toContain(plain(tradeCopy.lookLine("Arcane Signet", COLIN)));
  });

  it("says the same of the reader's own card", () => {
    render(<TradeBox {...box({ state: "lookYours", fromThem: [], fromYou: [{ ...gone, another: true }] })} />);
    expect(line().textContent).toContain(tradeCopy.printing.lookLineYours("Arcane Signet"));
  });
});
