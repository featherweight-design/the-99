// The all-brackets reference sheet (addendum R3): its figures come from `rules.ts`, its notes quote
// Wizards once per rule, and it marks no reader's bracket.

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { COMBO_POLICY, EXTRA_TURN_LIMIT, FAST_MANA_LIMIT, GAME_CHANGER_LIMIT, MASS_LAND_DENIAL_LIMIT } from "../../lib/bracket/rules";
import { BRACKETS_INTRO_SOURCE, BRACKETS_OCT25_SOURCE, BRACKET_RULES_SOURCE } from "../../lib/bracket/sources";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import { CardDetailProvider } from "../cards/card-detail-provider";
// The modal is loaded on demand; loaded here, after the mocks, a press draws it in the same tick.
await (await import("../cards/card-detail-provider")).warmCardModal();
import { AllBracketsSheet, allowance } from "./all-brackets-sheet";

const copy = deckAnalysisCopy.bracketsSheet;
const draw = () =>
  render(
    <CardDetailProvider fetchCard={async () => null}>
      <AllBracketsSheet onClose={() => {}} />
    </CardDetailProvider>,
  );

describe("allowance", () => {
  it("reads every figure off the rules' own constants (Dec 14, 2026)", () => {
    expect([1, 2, 3, 4, 5].map((b) => allowance("gameChangers", b as 1))).toEqual([
      GAME_CHANGER_LIMIT[1], GAME_CHANGER_LIMIT[2], GAME_CHANGER_LIMIT[3], GAME_CHANGER_LIMIT[4], null,
    ]);
    expect([1, 2, 3, 4, 5].map((b) => allowance("fastMana", b as 1))).toEqual([0, 0, FAST_MANA_LIMIT[3], FAST_MANA_LIMIT[4], null]);
    expect([1, 2, 3, 4, 5].map((b) => allowance("massLandDenial", b as 1))).toEqual([
      MASS_LAND_DENIAL_LIMIT, MASS_LAND_DENIAL_LIMIT, MASS_LAND_DENIAL_LIMIT, MASS_LAND_DENIAL_LIMIT, null,
    ]);
    expect([1, 2, 3, 4, 5].map((b) => allowance("extraTurns", b as 1))).toEqual([
      EXTRA_TURN_LIMIT, EXTRA_TURN_LIMIT, EXTRA_TURN_LIMIT, null, null,
    ]);
    expect(COMBO_POLICY[3]).toBe("forbidden");
    expect([1, 2, 3, 4, 5].map((b) => allowance("twoCardCombos", b as 1))).toEqual([0, 0, 0, null, null]);
  });
});

describe("AllBracketsSheet", () => {
  const noCap = deckAnalysisCopy.climb.noCap;

  it("draws the rules as rows and the five brackets as columns, on desktop", () => {
    draw();
    const table = screen.getByTestId("brackets-sheet-table-wide");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(6);
    expect(within(rows[0]).getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      deckAnalysisCopy.bracketsSheet.corner, "Exhibition", "Battlecruiser", "Clash", "High-Power", "Unlimited",
    ]);
    expect(within(rows[1]).getAllByRole("cell").map((c) => c.textContent)).toEqual(["0", "0", "3", "6", noCap]);
    expect(within(rows[2]).getAllByRole("cell").map((c) => c.textContent)).toEqual(["0", "0", "0", "3", noCap]);
    expect(within(rows[4]).getAllByRole("cell").map((c) => c.textContent)).toEqual(["1", "1", "1", noCap, noCap]);
  });

  it("transposes on the phone: brackets as rows, the five rules as columns", () => {
    draw();
    const table = screen.getByTestId("brackets-sheet-table-narrow");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(6);
    expect(within(rows[3]).getByRole("rowheader").textContent).toBe("Clash");
    expect(within(rows[3]).getAllByRole("cell").map((c) => c.textContent)).toEqual(["3", "0", "0", "1", "0"]);
  });

  it("sets every non-zero allowance in --fg / 600", () => {
    draw();
    const figures = screen.getAllByTestId("brackets-sheet-figure");
    const strong = figures.filter((f) => f.className.includes("font-semibold"));
    expect(strong.map((f) => f.textContent)).toEqual([
      "3", "6", "3", "1", "1", "1",
      "1", "1", "3", "1", "6", "3",
    ]);
  });

  it("quotes Wizards once per note, in curly quotes, tagged with its post", () => {
    draw();
    const notes = screen.getAllByTestId("brackets-sheet-note");
    expect(notes).toHaveLength(7);
    const quotes = screen.getAllByTestId("brackets-sheet-quote").map((q) => q.textContent);
    expect(quotes[0]).toBe(`“${copy.quotes.gameChangers.text}”${copy.quoteTag.intro}`);
    expect(quotes[3]).toBe(`“${copy.quotes.extraTurns.text}”${copy.quoteTag.dec26}`);
    expect(quotes[5]).toBe(`“${copy.quotes.tutors.text}”${copy.quoteTag.oct25}`);
    // The tutors note carries the findings' own `no limit` chip.
    expect(within(notes[5]).getByText(deckAnalysisCopy.findings.noLimit)).toBeTruthy();
  });

  it("names the rules' post and every quoted post in its foot", () => {
    draw();
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual([BRACKET_RULES_SOURCE.url, BRACKETS_INTRO_SOURCE.url, BRACKETS_OCT25_SOURCE.url, BRACKET_RULES_SOURCE.url]);
  });

  // R2-A, confirmed by Hugh: a reference, not a second climb.
  it("marks no bracket as the reader's", () => {
    draw();
    const sheet = screen.getByTestId("brackets-sheet");
    expect(sheet.textContent).not.toContain(deckAnalysisCopy.climb.roleHere);
    // No row or header carries a rank's tint; the marks' own art paints with a background by design.
    const tinted = [...sheet.querySelectorAll<HTMLElement>("[style]")]
      .filter((e) => !e.closest("[data-testid='bracket-mark'], [aria-hidden='true']"))
      .filter((e) => /background/.test(e.getAttribute("style")!));
    expect(tinted).toEqual([]);
    expect(sheet.querySelector("[data-role='yours']")).toBeNull();
  });
});
