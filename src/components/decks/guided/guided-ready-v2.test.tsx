import { describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Roles, ThemesFact, Weighed } from "./guided-ready-v2";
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

  it("keeps the Lands tile to its line when the roles carry the lands entry", () => {
    render(<Roles roles={[{ role: "lands", cards: [card("Forest", null, {}), card("Temple of the False God", null)] }]} lands={31} basics={30} />);
    fireEvent.click(screen.getByRole("button", { name: /Lands/ }));
    expect(screen.queryByText("Temple of the False God")).toBeNull();
  });

  it("opens one role at a time, closed on arrival, with each card's reason and tags (R3)", () => {
    const roles: ReadyRole[] = [
      { role: "ramp", cards: [card("Sol Ring", "Fast mana for an early Yuriko.", { kept: true })] },
      { role: "draw", cards: [card("Rhystic Study", null, { buy: true })] },
    ];
    render(<Roles roles={roles} lands={31} basics={14} />);
    expect(screen.getByText(copy.roles.label(33))).toBeTruthy();
    const ramp = screen.getByRole("button", { name: /Ramp/ });
    const draw = screen.getByRole("button", { name: /Card draw/ });
    expect(ramp.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Sol Ring")).toBeNull();
    fireEvent.click(ramp);
    expect(ramp.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Fast mana for an early Yuriko.")).toBeTruthy();
    expect(screen.getByText(copy.roles.kept)).toBeTruthy();
    fireEvent.click(draw);
    expect(ramp.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Sol Ring")).toBeNull();
    expect(screen.getByText(copy.roles.buy)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Lands/ }));
    expect(screen.getByText(copy.roles.lands(copy.roles.basics(14), copy.roles.others(17)))).toBeTruthy();
  });
});
