import type { ReactNode } from "react";
import { describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CardDetailProvider } from "../../cards/card-detail-provider";
import { cardDetailCopy } from "../../cards/card-detail-context";
import { KeyCards, MissedBracket, Roles, ThemesFact, Weighed, WinConditions } from "./guided-ready-v2";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import type { GuidedFacts, ReadyRole } from "../../../lib/guided/ready-v2";

const copy = guidedBuildCopy.run.result;
const facts: GuidedFacts = {
  lands: { count: 31, avg: 2.4, reveals: 3, basics: 14 },
  gameChangers: [],
  gcMax: 3,
  combos: false,
  spares: 40,
  winCons: [],
  wordsHeld: [],
  criticSwaps: 0,
  notes: [],
};
const card = (name: string, reason: string | null, more: Partial<{ kept: boolean; buy: boolean }> = {}) => ({ oracleId: name, name, imageUri: null, reason, kept: false, buy: false, price: null, ...more });

/** A card with an id opens card details, so its section renders inside the provider the page gives it. */
const Cards = ({ children }: { children: ReactNode }) => <CardDetailProvider fetchCard={async () => null}>{children}</CardDetailProvider>;

describe("Guided v2 Ready (addendum-ready-trust R2 to R4)", () => {
  it("leads the Themes fact with the first theme, the rest after it (R4)", () => {
    render(<ThemesFact themes={[{ label: "Ninjas", key: "ninjas" }, { label: "Reveal", key: null }]} fallbackKey="ninjas" />);
    expect(screen.getByText(copy.themesFact)).toBeTruthy();
    expect(screen.getByText("Ninjas")).toBeTruthy();
    expect(screen.getByText("· Reveal")).toBeTruthy();
  });

  it("draws the three standing rows and only the conditional rows that have something to say (R2)", () => {
    const { unmount } = render(<Weighed facts={facts} commanderName="Yuriko" bracket={3} money="$43.04 to buy" />);
    const rows = () => screen.getByTestId("guided-weighed").querySelectorAll("li");
    expect(rows()).toHaveLength(3);
    expect(screen.queryByText(copy.weighed.read("Yuriko"))).toBeNull();
    expect(screen.queryByText(copy.weighed.winCons)).toBeNull();
    unmount();
    render(<Weighed facts={{ ...facts, notes: ["Reveals pay off big mana values."], winCons: ["Yuriko"], wordsHeld: ["Fewer lands"], criticSwaps: 2 }} commanderName="Yuriko" bracket={3} money="$43.04 to buy" />);
    expect(rows()).toHaveLength(7);
    expect(screen.getByText(copy.weighed.read("Yuriko"))).toBeTruthy();
    expect(screen.getByText(copy.weighed.critic(2))).toBeTruthy();
  });

  it("lists the land cards in the Lands sheet, basics once with their count (K3)", () => {
    render(<Roles roles={[{ role: "lands", cards: [{ ...card("Forest", null), quantity: 30 }, card("Temple of the False God", null)] }]} lands={31} basics={30} />, { wrapper: Cards });
    fireEvent.click(screen.getByRole("button", { name: /Lands/ }));
    expect(screen.getByText("Temple of the False God")).toBeTruthy();
    expect(screen.getByText("×30")).toBeTruthy();
  });

  it("draws the read a line per note, the short lines where the run has them, and names three win conditions (K5)", () => {
    const notes = ["The first full note.", "The second full note."];
    const { unmount } = render(<Weighed facts={{ ...facts, notes }} commanderName="Yuriko" bracket={3} money="$1" />);
    expect(screen.getAllByRole("listitem").map((n) => n.textContent)).toEqual(expect.arrayContaining(notes.map((n) => `·${n}`)));
    unmount();
    render(<Weighed facts={{ ...facts, notes, notesShort: ["Short one.", null], winCons: ["A", "B", "C", "D", "E"] }} commanderName="Yuriko" bracket={3} money="$1" />);
    expect(screen.getByText("Short one.")).toBeTruthy();
    expect(screen.queryByText("The first full note.")).toBeNull();
    expect(screen.getByText("The second full note.")).toBeTruthy();
    expect(screen.getByText("A · B · C · 2 more")).toBeTruthy();
  });

  it("opens a role's cards in a sheet, as an image grid with each card's marks (K2, K4, K8)", () => {
    const roles: ReadyRole[] = [
      { role: "ramp", cards: [card("Sol Ring", "Fast mana for an early Yuriko.", { kept: true })] },
      { role: "draw", cards: [{ ...card("Rhystic Study", null, { buy: true }), oracleId: "o1", imageUri: "r.jpg", price: { cents: 950, foilCents: null, etchedCents: null, asOf: new Date() } }] },
    ];
    render(<Roles roles={roles} lands={31} basics={14} />, { wrapper: Cards });
    expect(screen.getByText(copy.roles.label(33))).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Ramp/ }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    // A role outside the plan's is an image grid: its cards' reasons are not drawn (K8).
    expect(screen.getByText("Sol Ring")).toBeTruthy();
    expect(screen.queryByText("Fast mana for an early Yuriko.")).toBeNull();
    expect(screen.getByText(copy.roles.kept)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: copy.roles.sheetClose(copy.roles.names.ramp) }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Card draw/ }));
    expect(screen.getByText("Rhystic Study")).toBeTruthy();
    expect(screen.getByText("$9.50")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: copy.roles.sheetClose(copy.roles.names.draw) }));
    fireEvent.click(screen.getByRole("button", { name: /Lands/ }));
    expect(screen.getByText(copy.roles.lands(copy.roles.basics(14), copy.roles.others(17)))).toBeTruthy();
  });

  it("opens a role the plan rests on with a sentence a card (K8)", () => {
    render(<Roles roles={[{ role: "engine", cards: [card("Fauna Shaman", "Finds the Elf you need.")] }]} lands={0} basics={0} />, { wrapper: Cards });
    fireEvent.click(screen.getByRole("button", { name: /Engines/ }));
    expect(screen.getByText("Finds the Elf you need.")).toBeTruthy();
    expect(screen.getByText(copy.roles.sheetLeadTold)).toBeTruthy();
  });

  it("draws four win conditions, names the rest, and leaves their row out of What we weighed (K9)", () => {
    const wins = ["A", "B", "C", "D", "E", "F"].map((n) => card(n, `How ${n} wins.`));
    const { container, rerender } = render(<WinConditions cards={wins} />, { wrapper: Cards });
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    // The ones past four are named, and each name opens its card.
    expect(screen.getByRole("button", { name: cardDetailCopy.triggerAria("E") })).toBeTruthy();
    expect(screen.getByRole("button", { name: cardDetailCopy.triggerAria("F") })).toBeTruthy();
    rerender(<Roles roles={[{ role: "wincon", cards: wins }, { role: "ramp", cards: [card("Sol Ring", null)] }]} lands={0} basics={0} />);
    expect(screen.getByText(copy.roles.labelOther(1))).toBeTruthy();
    expect(screen.queryByText(copy.roles.names.wincon)).toBeNull();
    rerender(<WinConditions cards={[]} />);
    expect(container.querySelector("section")).toBeNull();
    rerender(<Weighed facts={{ ...facts, winCons: ["A"] }} commanderName={null} bracket={3} money="$1" winsShown />);
    expect(screen.queryByText(copy.weighed.winCons)).toBeNull();
  });

  it("draws Key cards only when a card qualifies (K1)", () => {
    const old: ReadyRole[] = [{ role: "wincon", cards: [card("Draco", "Big reveal.")] }];
    const { container, rerender } = render(<KeyCards roles={old} shown={new Set()} />, { wrapper: Cards });
    expect(container.querySelector("section")).toBeNull();
    rerender(<KeyCards roles={[{ role: "payoff", cards: [{ ...card("Draco", "Big reveal."), oracleId: "o1", imageUri: "d.jpg" }] }]} shown={new Set()} />);
    expect(screen.getByText(copy.roles.one.payoff)).toBeTruthy();
    const why = screen.getByText("Big reveal.").id;
    expect(screen.getAllByRole("button", { name: /Draco/ }).some((b) => b.getAttribute("aria-describedby") === why)).toBe(true);
  });

  it("says how the deck reached its bracket, and the bracket it plays as on a miss (bracket round K12-K14)", () => {
    const w = copy.weighed;
    const reach = { target: 4 as const, reached: true, heldBy: null, plays: 4 as const, extraTurns: ["Time Warp", "Temporal Mastery"], fastMana: [], comboCards: [] };
    const { unmount } = render(<Weighed facts={{ ...facts, gcMax: 6, reach }} commanderName={null} bracket={4} money="$1" />);
    expect(screen.getByText(w.extraTurnsLine(["Time Warp", "Temporal Mastery"]))).toBeTruthy();
    unmount();
    const combo = render(<Weighed facts={{ ...facts, gcMax: 6, combos: true, reach: { ...reach, extraTurns: [], comboCards: [["Toralf, God of Fury", "Blasphemous Act"]] } }} commanderName={null} bracket={4} money="$1" />);
    expect(screen.getByText(w.comboOneLine("Toralf, God of Fury + Blasphemous Act"))).toBeTruthy();
    expect(screen.getByText(w.bracketThroughOne(w.named(4, "High-Power"), w.routes.comboOne))).toBeTruthy();
    combo.unmount();
    // A miss draws the bracket it plays as, naming no route.
    render(<Weighed facts={{ ...facts, gameChangers: ["Rhystic Study"], reach: { ...reach, reached: false, heldBy: "owned", plays: 3 } }} commanderName={null} bracket={4} money="$1" />);
    expect(screen.queryByText(w.extraTurnsLine(["Time Warp", "Temporal Mastery"]))).toBeNull();
    expect(screen.getByTestId("guided-weighed").textContent).toContain("Clash");
  });

  it("counts a Game Changer commander toward the bracket's route", () => {
    const w = copy.weighed;
    render(<Weighed facts={{ ...facts, reach: { target: 3, reached: true, heldBy: null, plays: 3, gameChangers: ["Urza, Lord High Artificer"] } }} commanderName={null} bracket={3} money="$1" />);
    expect(screen.getByText(w.bracketThroughOne(w.named(3, "Clash"), w.routes.gameChangers))).toBeTruthy();
    expect(screen.getByTestId("guided-weighed").textContent).toContain("Urza, Lord High Artificer");
  });

  it("names the mass land denial that takes a deck past High-Power", () => {
    const w = copy.weighed;
    render(<Weighed facts={{ ...facts, reach: { target: 5, reached: true, heldBy: null, plays: 5, landDenial: ["Armageddon"] } }} commanderName={null} bracket={5} money="$1" />);
    expect(screen.getByText(w.bracketThroughOne(w.named(5, "Unlimited"), w.routes.landDenial))).toBeTruthy();
    expect(screen.getByText(w.landDenialOneLine("Armageddon"))).toBeTruthy();
  });

  it("calls out a miss with the player's limit", () => {
    const w = copy.weighed;
    render(<MissedBracket picked={4} plays={3} why={w.missedWhy.ownedHigh} />);
    expect(screen.getByTestId("guided-missed-bracket").textContent).toContain(w.missedWhy.ownedHigh);
  });
});
