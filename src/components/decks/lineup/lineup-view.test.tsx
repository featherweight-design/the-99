import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { LineupData, LineupDeck } from "../../../lib/lineup/types";
import { cardDetailCopy } from "../../cards/card-detail-provider";
import { LineupView } from "./lineup-view";
import { decksStatsCopy } from "../../../lib/copy/decks-stats";

const NOW = "2026-10-11T12:00:00.000Z";
const game = (day: string, result: "win" | "loss" = "loss", podSize = 4) => ({ result, playedAt: `${day}T20:00:00.000Z`, podSize });
const deck = (name: string, over: Partial<LineupDeck> = {}): LineupDeck => ({ id: name.toLowerCase(), name, identity: [], brew: false, bracket: null, games: [], build: null, basis: name, ...over });
const DATA: LineupData = {
  decks: [
    deck("Tovolar", { identity: ["R", "G"], bracket: { permits: [1, 2], answered: 2 }, games: [game("2026-09-12"), game("2026-07-17", "loss", 3)] }),
    deck("Scrappy", { identity: ["W", "R", "G"], games: [game("2026-10-05", "win")] }),
    deck("Gishath", { identity: ["W", "R", "G"], brew: true, bracket: { permits: [4], answered: null } }),
    deck("Eldrazi", { bracket: { permits: [3], answered: null } }),
  ],
  pricesAsOf: null,
  shared: null,
  cardCounts: { all: 0, finished: 0 }, collection: null,
};

const draw = (data = DATA, _id?: string) =>
  render(<LineupView data={data} now={NOW} viewSwitch={<span>switch</span>} />);
const card = (id: string) => document.querySelector(`[data-stats-card="${id}"]`) as HTMLElement;

describe("LineupView: the door to Games", () => {
  it("offers See every game from the recency card, to the Games view with no filter on", () => {
    draw();
    const door = within(card("recency")).getByRole("link", { name: decksStatsCopy.recency.everyGame });
    expect(door.getAttribute("href")).toBe("/decks?view=games");
  });

  it("offers none when no deck has a game to see", () => {
    // The positive control: the same card, drawn from data that has games, carries the door.
    const { unmount } = draw();
    expect(within(card("recency")).queryByRole("link", { name: decksStatsCopy.recency.everyGame })).not.toBeNull();
    unmount();
    draw({ ...DATA, decks: DATA.decks.map((d) => ({ ...d, games: [] })) });
    expect(card("recency")).not.toBeNull();
    expect(screen.queryByRole("link", { name: /See every game/ })).toBeNull();
  });
});

describe("LineupView: keyboard", () => {
  it("makes the filter one tab stop, and the arrows move the selection", () => {
    draw(DATA);
    const [all, fin] = screen.getAllByRole("radio").slice(0, 2);
    expect([all.tabIndex, fin.tabIndex]).toEqual([0, -1]);
    fireEvent.keyDown(all, { key: "ArrowRight" });
    expect(screen.getAllByRole("radio")[1].getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(screen.getAllByRole("radio")[1]);
  });
});

describe("LineupView: the filter", () => {
  it("leaves brews out of every chart under Finished only, and says so", () => {
    draw(DATA);
    expect(screen.getAllByText("4 decks · 1 brew included").length).toBeGreaterThan(0);
    expect(within(card("brackets")).getByText("Gishath")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("radio", { name: decksStatsCopy.filter.finished })[0]);
    expect(screen.getAllByText("3 finished decks · 1 brew left out").length).toBeGreaterThan(0);
    expect(within(card("brackets")).queryByText("Gishath")).toBeNull();
  });
});

describe("LineupView: one deck", () => {
  it("says 1 deck under All decks, and counts what Finished only kept when the only deck is a brew", () => {
    draw({ decks: [deck("Gishath", { brew: true })], pricesAsOf: null, shared: null, cardCounts: { all: 0, finished: 0 }, collection: null });
    expect(screen.getAllByText(decksStatsCopy.filter.one).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("radio", { name: decksStatsCopy.filter.finished })[0]);
    expect(screen.getAllByText("0 finished decks · 1 brew left out").length).toBeGreaterThan(0);
  });
});

describe("LineupView: recency", () => {
  it("draws a lane per played deck, stalest group first, with raw results and pod sizes, and every never-played deck", () => {
    draw();
    const lanes = [...card("recency").querySelectorAll("[data-stats-lane]")].map((l) => l.getAttribute("data-stats-lane"));
    expect(lanes).toEqual(["tovolar", "scrappy"]);
    expect(within(card("recency")).getByText("won 1 of 3")).toBeTruthy();
    // The beads are hidden from the tree; the sr-only line says every game, oldest first.
    expect(card("recency").querySelector('[data-stats-lane="tovolar"] .sr-only')?.textContent).toContain("lost Jul 17, lost Sep 12");
    const never = card("recency").querySelector("[data-stats-never]") as HTMLElement;
    expect(within(never).getAllByRole("link").map((a) => a.textContent)).toEqual(["Eldrazi", "Gishath"]);
    expect(within(never).getByRole("link", { name: "Eldrazi" }).getAttribute("href")).toBe("/decks/eldrazi");
  });

  it("groups played decks by the age of their last game, an empty group left out (L1)", () => {
    draw();
    const groups = [...card("recency").querySelectorAll("[data-stats-age]")].map((g) => g.getAttribute("data-stats-age"));
    // Scrappy played 6 days before NOW; Tovolar's last game is 29 days before.
    expect(groups).toEqual(["month", "week"]);
    expect(card("recency").querySelector('[data-stats-age="week"] [data-stats-lane="scrappy"]')).not.toBeNull();
    expect(card("recency").querySelector('[data-stats-age="month"] [data-stats-lane="tovolar"]')).not.toBeNull();
    expect(card("recency").querySelector('[data-stats-age="quarter"]')).toBeNull();
  });

  it("draws every game as a bead on a short row, and counts the rest past the cap", () => {
    const many = Array.from({ length: 15 }, (_, i) => game(`2026-10-${String(i + 1).padStart(2, "0")}`));
    draw({ ...DATA, decks: [deck("Busy", { games: many })] });
    const lane = card("recency").querySelector('[data-stats-lane="busy"]') as HTMLElement;
    expect(lane.querySelectorAll("[data-result-bead]").length).toBeGreaterThan(0);
    expect(within(lane).getAllByText("+3").length).toBeGreaterThan(0);
  });

  it("says no games are logged when none are, with every deck under Never played", () => {
    draw({ ...DATA, decks: DATA.decks.map((d) => ({ ...d, games: [] })) });
    expect(within(card("recency")).getByText(decksStatsCopy.recency.noGames)).toBeTruthy();
    expect(within(card("recency")).getByText("4 of 4")).toBeTruthy();
  });
});

describe("LineupView: brackets and colors", () => {
  it("files each deck on its own bracket row, a range on the boundary row, and the rest under not analyzed", () => {
    draw(DATA);
    const row = (label: string) => card("brackets").querySelector(`[data-stats-slot="${label}"]`) as HTMLElement;
    expect(within(row("1–2")).getByText("Tovolar")).toBeTruthy();
    expect(within(row("1–2")).getByRole("img", { name: decksStatsCopy.spread.declared(2) })).toBeTruthy();
    expect(within(row("1–2")).getByRole("img", { name: "bracket 1 to 2" })).toBeTruthy();
    expect(within(row("3")).getByText("Eldrazi")).toBeTruthy();
    expect(within(row("not-analyzed")).getByText("Scrappy")).toBeTruthy();
    // Only reachable ranges draw (B3): an empty slot is left out.
    expect(row("5")).toBeNull();
  });

  it("draws one segment per deck on every color row, the first N lit for the N decks that play it", () => {
    draw(DATA);
    const lit = (c: string) => [...card("colors").querySelectorAll(`[data-stats-color="${c}"] [aria-hidden] > span`)].map((s) => (s.hasAttribute("data-lit") ? 1 : 0));
    expect(lit("R")).toEqual([1, 1, 1, 0]);
    expect(lit("W")).toEqual([1, 1, 0, 0]);
    expect(lit("C")).toEqual([1, 0, 0, 0]);
    expect(within(card("colors")).getByText("3 of 4", { selector: "[data-stats-color='R'] span" })).toBeTruthy();
    expect(within(card("colors")).getByRole("img", { name: "Red" }).getAttribute("src")).toBe("/mana/R.svg");
  });

  it("marks no deck chosen, though Among compares one: no chip in accent and no ringed segment", () => {
    const b = { manaValue: 3, lands: 36, ramp: 10, draw: 10, removal: 8, valueCents: 100 };
    draw({ ...DATA, decks: DATA.decks.map((d) => ({ ...d, build: b })) });
    expect(within(card("among")).getByRole("combobox", { name: decksStatsCopy.among.selectAria })).toBeTruthy();
    expect(card("brackets").querySelector('[class*="border-[color:var(--accent)]"]')).toBeNull();
    // The band heading (diamond and count) wears the accent on every card; any other accent ink is a chosen mark.
    const accented = [...card("brackets").querySelectorAll('[class*="text-[color:var(--accent-text)]"]')].filter((e) => !e.closest("h3"));
    expect(accented).toEqual([]);
    expect([...card("colors").querySelectorAll("[data-stats-color] [aria-hidden] > span")].some((s) => (s as HTMLElement).style.boxShadow)).toBe(false);
  });
});

describe("LineupView: the deck table and among", () => {
  const b = (ramp: number, valueCents: number) => ({ manaValue: 3, lands: 36, ramp, draw: 10, removal: 8, valueCents });
  const BUILT: LineupData = {
    decks: [
      deck("Tovolar", { games: [game("2026-09-12")], build: b(15, 11222) }),
      deck("Scrappy", { games: [game("2026-10-05", "win")], build: b(18, 10964) }),
      deck("Brago", { build: b(7, 17631) }),
    ],
    pricesAsOf: "2026-10-11T10:00:00.000Z",
    shared: null,
    cardCounts: { all: 0, finished: 0 }, collection: null,
  };

  const rows = () => [...card("decks").querySelectorAll('[role="table"] [data-stats-deck-row]')].map((r) => r.getAttribute("data-stats-deck-row"));

  it("compares the deck played most recently by default, with its rank, most first", () => {
    draw(BUILT);
    const ramp = card("among").querySelector('[data-stats-strip="ramp"]') as HTMLElement;
    expect(within(ramp).getByText("1st of 3")).toBeTruthy();
    expect(within(ramp).getByText("median 15")).toBeTruthy();
    expect((within(card("among")).getByRole("combobox", { name: decksStatsCopy.among.selectAria }) as HTMLSelectElement).value).toBe("scrappy");
  });

  it("follows the chosen deck in Among and marks it in the deck table", () => {
    draw(BUILT);
    fireEvent.change(within(card("among")).getByRole("combobox"), { target: { value: "brago" } });
    expect(within(card("among").querySelector('[data-stats-strip="valueCents"]') as HTMLElement).getByText("1st of 3")).toBeTruthy();
  });

  it("draws every deck in the table, Value first by default, and sorts by a pressed head with aria-sort (T2)", () => {
    draw(BUILT);
    expect(rows()).toEqual(["brago", "tovolar", "scrappy"]);
    const heads = within(card("decks")).getAllByRole("columnheader");
    expect(heads.filter((h) => h.getAttribute("aria-sort") === "descending").map((h) => h.textContent)).toEqual([`${decksStatsCopy.table.cols.value} ${decksStatsCopy.table.sorted}`]);
    fireEvent.click(within(card("decks")).getByRole("button", { name: decksStatsCopy.table.cols.ramp }));
    expect(rows()).toEqual(["scrappy", "tovolar", "brago"]);
    expect(within(card("decks")).getByRole("columnheader", { name: `${decksStatsCopy.table.cols.ramp} ${decksStatsCopy.table.sorted}` }).getAttribute("aria-sort")).toBe("descending");
    fireEvent.click(within(card("decks")).getByRole("button", { name: decksStatsCopy.table.cols.lands }));
    // Equal figures fall back to the name.
    expect(rows()).toEqual(["brago", "scrappy", "tovolar"]);
  });

  it("shows a dash for a deck with no figures, sorted last (T4)", () => {
    draw({ ...BUILT, decks: [...BUILT.decks, deck("Plain")] });
    expect(rows().at(-1)).toBe("plain");
    const row = card("decks").querySelector('[role="table"] [data-stats-deck-row="plain"]') as HTMLElement;
    expect(within(row).getAllByText(decksStatsCopy.table.noFigures).length).toBeGreaterThan(0);
  });

  it("draws the price age in the table's foot", () => {
    draw(BUILT);
    expect(within(card("decks")).getByText(/Mana Pool prices, 2h ago/)).toBeTruthy();
  });

  it("draws neither Among nor a chosen mark with one deck (T1)", () => {
    draw({ decks: [BUILT.decks[0]], pricesAsOf: null, shared: null, cardCounts: { all: 0, finished: 0 }, collection: null });
    expect(card("among")).toBeNull();
    expect(card("decks")).not.toBeNull();
  });
});

describe("LineupView: cards your decks share", () => {
  const SH: LineupData = {
    ...DATA,
    shared: [
      { oracleId: "sol", name: "Sol Ring", imageUri: null, owned: 2, decks: [{ id: "tovolar", wants: 1, held: 1 }, { id: "scrappy", wants: 1, held: 0 }, { id: "gishath", wants: 1, held: 1 }] },
      { oracleId: "signet", name: "Arcane Signet", imageUri: null, owned: 4, decks: [{ id: "tovolar", wants: 1, held: 1 }, { id: "eldrazi", wants: 1, held: 1 }] },
    ],
  };

  it("draws a square per deck, held filled and short dashed, with the count against what you own", () => {
    render(<LineupView data={SH} now={NOW} viewSwitch={null} />);
    const sol = card("shared").querySelector('[data-stats-shared="sol"]') as HTMLElement;
    expect(sol.querySelectorAll("[data-held]").length).toBe(2);
    expect(within(sol).getByText("3 decks")).toBeTruthy();
    expect(within(sol).getByText("you own 2")).toBeTruthy();
    expect(within(sol).getByRole("button", { name: cardDetailCopy.triggerAria("Sol Ring") })).toBeTruthy();
    expect(within(card("shared")).getByText("2 cards in 2+ decks · 0 in 5+ · basics not counted")).toBeTruthy();
  });

  it("opens a short row to name the decks with no copy, and links to Shopping for all decks", () => {
    render(<LineupView data={SH} now={NOW} viewSwitch={null} />);
    fireEvent.click(within(card("shared")).getByRole("button", { name: /^Copies left of Sol Ring/ }));
    expect(within(card("shared")).getByText("No copy left for Scrappy.")).toBeTruthy();
    expect(within(card("shared")).getByRole("link", { name: "1 on Shopping for all decks" }).getAttribute("href")).toBe("/decks/shopping");
  });

  it("opens a row whose only short deck holds some of its copies, naming no deck and still linking the buy", () => {
    const rats = { oracleId: "rats", name: "Relentless Rats", imageUri: null, owned: 3, decks: [{ id: "tovolar", wants: 4, held: 1 }, { id: "gishath", wants: 2, held: 2 }] };
    render(<LineupView data={{ ...SH, shared: [rats] }} now={NOW} viewSwitch={null} />);
    expect(card("shared").querySelectorAll('[data-stats-shared="rats"] [data-held]').length).toBe(2);
    fireEvent.click(within(card("shared")).getByRole("button", { name: /^Copies left of Relentless Rats/ }));
    expect(within(card("shared")).queryByText(/^No copy left/)).toBeNull();
    expect(within(card("shared")).getByRole("link", { name: "3 on Shopping for all decks" })).toBeTruthy();
  });

  it("lists only the cards wanted more than owned under that chip", () => {
    render(<LineupView data={SH} now={NOW} viewSwitch={null} />);
    fireEvent.click(within(card("shared")).getByRole("radio", { name: "Wanted more than you own · 1" }));
    expect([...card("shared").querySelectorAll("[data-stats-shared]")].map((r) => r.getAttribute("data-stats-shared"))).toEqual(["sol"]);
  });

  it("draws the shared cards' filter as a radiogroup, In the most decks chosen first", () => {
    render(<LineupView data={SH} now={NOW} viewSwitch={null} />);
    const group = within(card("shared")).getByRole("radiogroup", { name: decksStatsCopy.shared.chipsAria });
    expect(card("shared").querySelector("[aria-pressed]")).toBeNull();
    expect(within(group).getByRole("radio", { name: decksStatsCopy.shared.chipMost })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(within(group).getByRole("radio", { name: "Wanted more than you own · 1" }));
    expect(within(group).getByRole("radio", { name: "Wanted more than you own · 1" })).toHaveAttribute("aria-checked", "true");
    expect(within(group).getByRole("radio", { name: decksStatsCopy.shared.chipMost })).toHaveAttribute("aria-checked", "false");
  });

  it("says no card is in two decks when the decks share none, and counts one card in the singular", () => {
    render(<LineupView data={{ ...SH, shared: [] }} now={NOW} viewSwitch={null} />);
    expect(within(card("shared")).getByText(decksStatsCopy.shared.none)).toBeTruthy();
    expect(within(card("shared")).getByText("4 decks · 0 cards")).toBeTruthy();
  });

  it("counts every distinct card in scope in the denominator, and says nothing is in scope with zero decks", () => {
    render(<LineupView data={{ ...SH, cardCounts: { all: 120, finished: 100 } }} now={NOW} viewSwitch={null} />);
    expect(within(card("shared")).getByText("4 decks · 120 cards")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("radio", { name: decksStatsCopy.filter.finished })[0]);
    expect(within(card("shared")).getByText("3 decks · 100 cards")).toBeTruthy();
  });

  it("uses the plural denominator, not the one-deck shorthand, when Finished only keeps no deck", () => {
    render(<LineupView data={{ ...SH, decks: [deck("Gishath", { brew: true }), deck("Kratos", { brew: true })] }} now={NOW} viewSwitch={null} />);
    fireEvent.click(screen.getAllByRole("radio", { name: decksStatsCopy.filter.finished })[0]);
    expect(within(card("shared")).getByText("0 decks · 0 cards")).toBeTruthy();
  });

  it("says a card is shared once two decks play it, with one deck (T1)", () => {
    render(<LineupView data={{ ...SH, decks: [DATA.decks[0]] }} now={NOW} viewSwitch={null} />);
    expect(within(card("shared")).getByText(decksStatsCopy.shared.one)).toBeTruthy();
  });
});

describe("LineupView: your collection, put to work", () => {
  const CO: LineupData = {
    ...DATA,
    collection: {
      copies: 120, cards: 80, valueCents: 30_000, pricedCopies: 120, asOf: null,
      all: { inDeckCopies: 40, inDeckCents: 21_000 },
      finished: { inDeckCopies: 30, inDeckCents: 15_000 },
      wanted: [
        { oracleId: "boots", name: "Swiftfoot Boots", imageUri: null, owned: 2, wants: [], hits: [{ deckId: "gishath", pct: 58 }, { deckId: "tovolar", pct: 25 }] },
        { oracleId: "beast", name: "Beast Within", imageUri: null, owned: 1, wants: [], hits: [{ deckId: "tovolar", pct: 47 }] },
        { oracleId: "path", name: "Path to Exile", imageUri: null, owned: 1, wants: [], hits: [{ deckId: "scrappy", pct: 22 }] },
      ],
    },
  };

  it("splits every copy into in a deck or not, and says what share of the value they hold", () => {
    draw(CO);
    expect(within(card("collection")).getByText("120 copies · 80 cards")).toBeTruthy();
    expect(within(card("collection")).getByText("33% of your copies hold 70% of your value.")).toBeTruthy();
    // One square per 10 copies (4 of 12) and per $10 (21 of 30), filled where in a deck.
    expect(card("collection").querySelectorAll("[data-unit-in]").length).toBe(25);
    fireEvent.click(screen.getAllByRole("radio", { name: decksStatsCopy.filter.finished })[0]);
    expect(within(card("collection")).getByText("25% of your copies hold 50% of your value.")).toBeTruthy();
  });

  it("lists idle copies your commanders run, cut at 40% by default and recounting with the select", () => {
    draw(CO);
    const rows = () => [...card("collection").querySelectorAll("[data-stats-wanted]")].map((r) => r.getAttribute("data-stats-wanted"));
    expect(rows()).toEqual(["boots", "beast"]);
    expect(within(card("collection")).getByText("of Gishath decks")).toBeTruthy();
    fireEvent.click(within(card("collection")).getByRole("radio", { name: "20% or more · 3" }));
    expect(rows()).toEqual(["boots", "beast", "path"]);
    fireEvent.change(within(card("collection")).getByRole("combobox", { name: decksStatsCopy.collection.selectAria }), { target: { value: "tovolar" } });
    expect(rows()).toEqual(["beast", "boots"]);
    expect(within(card("collection")).getByRole("radio", { name: "40% or more · 1" })).toBeTruthy();
  });

  it("draws the collection cuts as a radiogroup, its string values mapping back to the cut", () => {
    draw(CO);
    const group = within(card("collection")).getByRole("radiogroup", { name: decksStatsCopy.collection.cutsAria });
    expect(card("collection").querySelector("[aria-pressed]")).toBeNull();
    const forty = within(group).getByRole("radio", { name: "40% or more · 2" });
    expect(forty).toHaveAttribute("aria-checked", "true");
    fireEvent.keyDown(forty, { key: "ArrowRight" });
    expect(within(group).getByRole("radio", { name: "20% or more · 3" })).toHaveAttribute("aria-checked", "true");
    expect([...card("collection").querySelectorAll("[data-stats-wanted]")].map((r) => r.getAttribute("data-stats-wanted"))).toEqual(["boots", "beast", "path"]);
  });

  it("says when only some copies are priced, and drops the value with none priced", () => {
    const c = CO.collection!;
    const { unmount } = draw({ ...CO, collection: { ...c, pricedCopies: 90 } });
    expect(within(card("collection")).getByText(/90 of 120 copies priced/)).toBeTruthy();
    unmount();
    draw({ ...CO, collection: { ...c, pricedCopies: 0, valueCents: 0, all: { ...c.all, inDeckCents: 0 }, finished: { ...c.finished, inDeckCents: 0 } } });
    expect(within(card("collection")).queryByText(decksStatsCopy.collection.valueIn)).toBeNull();
    expect(within(card("collection")).queryByText(/of your value/)).toBeNull();
  });

  it("draws a bounded field for a huge collection, each square standing for more", () => {
    const c = CO.collection!;
    draw({ ...CO, collection: { ...c, copies: 2_000_000, pricedCopies: 2_000_000 } });
    expect(within(card("collection")).getByText("1 square = 10,000 copies")).toBeTruthy();
    expect(card("collection").querySelectorAll("[aria-hidden] > span").length).toBeLessThanOrEqual(1100);
  });

  it("dates its caption by its own price read, not the decks'", () => {
    const c = CO.collection!;
    draw({ ...CO, pricesAsOf: new Date(Date.parse(NOW) - 5 * 3_600_000).toISOString(), collection: { ...c, asOf: new Date(Date.parse(NOW) - 2 * 3_600_000).toISOString() } });
    expect(within(card("collection")).getByText("Basics not counted · Mana Pool prices, 2h ago")).toBeTruthy();
  });

  it("cuts on the share as read, so 39.6% is not 40% or more, and shows it as 39%", () => {
    const c = CO.collection!;
    draw({ ...CO, collection: { ...c, wanted: c.wanted.map((w) => (w.oracleId === "boots" ? { ...w, hits: [{ deckId: "gishath", pct: 39.6 }] } : w)) } });
    const rows = () => [...card("collection").querySelectorAll("[data-stats-wanted]")].map((r) => r.getAttribute("data-stats-wanted"));
    expect(rows()).toEqual(["beast"]);
    fireEvent.click(within(card("collection")).getByRole("radio", { name: "20% or more · 3" }));
    expect(within(card("collection")).getByText("39%")).toBeTruthy();
  });
});
