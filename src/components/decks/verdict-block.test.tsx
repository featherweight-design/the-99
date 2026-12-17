import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { slotDeck } from "../../lib/bracket/slot";
import type { ComboRef, FlagSource } from "../../lib/profile/types";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import { COMMANDER, deckProfile, population, profileCard } from "./__fixtures__/deck-profile";
import { VerdictBlock, analyzedLine, analyzedWhen } from "./verdict-block";
import { DIM_OPACITY } from "./bracket-mark";

/**
 * Every case here is built from a REAL profile through the REAL verdict, because the readings
 * this block draws are a function of the permitted range and nothing else. A hand-written
 * verdict could hold a range `permitsFor` never returns, and the block would then be tested
 * against a deck that cannot exist.
 */

const PARTNER = profileCard("cmd2", "Tymna the Weaver");

const combo = (pieces: string[]): ComboRef => ({
  variantId: "v1",
  cards: pieces.map((p) => ({ oracleId: p, name: p })),
  produces: ["Infinite mana"],
  bracketTag: "casual",
  usesCommander: true,
  manaValueNeeded: null,
  manaNeeded: null,
  steps: null,
  notablePrerequisites: null,
});

/**
 * The shapes `permitsFor` returns under the Dec 14, 2026 rules, each reached the way a real deck
 * reaches it. `[2]` is in the type but no deck reaches it: Exhibition and Battlecruiser now share
 * every limit, so a deck that passes one passes both and reads `[1,2]`.
 */
const SEVEN_GCS = ["a", "b", "c", "d", "e", "f", "g"];
const SHAPES = {
  "1,2": () => deckProfile(),
  "3": () =>
    deckProfile({
      cards: [COMMANDER, profileCard("rhystic", "Rhystic Study"), profileCard("cyc", "Cyclonic Rift")],
      gameChangerIds: new Set(["rhystic", "cyc"]),
    }),
  "4,5": () =>
    deckProfile({
      cards: [COMMANDER, ...["a", "b", "c", "d"].map((id) => profileCard(id, `GC ${id}`))],
      gameChangerIds: new Set(["a", "b", "c", "d"]),
    }),
  /** Past a High-Power limit of zero: one mass land denial card. */
  "5": () =>
    deckProfile({
      cards: [COMMANDER, profileCard("armageddon", "Armageddon")],
      mldFlags: new Map([["armageddon", ["oracle_rule"] as FlagSource[]]]),
    }),
  /** Past two High-Power limits that differ: seven game changers, four of them fast mana. */
  "5-two-limits": () =>
    deckProfile({
      cards: [COMMANDER, ...SEVEN_GCS.map((id) => profileCard(id, `GC ${id}`))],
      gameChangerIds: new Set(SEVEN_GCS),
      fastManaIds: new Set(SEVEN_GCS.slice(0, 4)),
    }),
  /** A two-card combo: High-Power or Unlimited, whatever its tutors reach. */
  "4,5-combo": () =>
    deckProfile({
      cards: [COMMANDER, PARTNER],
      commanderOracleIds: [COMMANDER.oracleId, PARTNER.oracleId],
      twoCardCombos: [combo([COMMANDER.oracleId, PARTNER.oracleId])],
    }),
};

const drawn = (key: keyof typeof SHAPES) => {
  const profile = SHAPES[key]();
  return { verdict: slotDeck(profile), profile };
};

const draw = (key: keyof typeof SHAPES, permits = key as string) => {
  const profile = SHAPES[key]();
  const verdict = slotDeck(profile);
  expect(verdict.permits.join(",")).toBe(permits);
  render(<VerdictBlock analyzedAt={new Date().toISOString()} verdict={verdict} profile={profile} />);
  return verdict;
};

// The sentence is drawn as one span per copy row, so no element's own text holds it all: match the paragraph's text.
const sentence = (text: string) => (_content: string, el: Element | null) => el?.tagName === "P" && el.textContent === text;

describe("the head (Analysis tab handoff §2, row 2)", () => {
  // A RANGE draws both marks, the upper at 0.65 with a `/` between them, and names both brackets.
  // No label, no pill, and no `Split`: the redrawn box retires all three.
  it("names both brackets beside both marks on a range", () => {
    draw("4,5");
    expect(screen.getByTestId("verdict-name").textContent).toBe("High-Power or Unlimited");
    const marks = within(screen.getByTestId("verdict-marks")).getAllByTestId("bracket-mark");
    expect(marks.map((m) => m.dataset.bracket)).toEqual(["4", "5"]);
    expect((marks[1].parentElement as HTMLElement).style.opacity).toBe(String(DIM_OPACITY));
    expect(screen.getByTestId("verdict-marks").textContent).toContain("/");
    expect(screen.queryByText("Split")).toBeNull();
    expect(screen.queryByRole("heading", { name: deckAnalysisCopy.verdict.heading })).toBeNull();
  });

  it("names one bracket once, beside one mark, on an exact reading", () => {
    draw("3");
    expect(screen.getAllByText("Clash")).toHaveLength(1);
    expect(screen.getAllByTestId("bracket-mark")).toHaveLength(1);
  });

  // THE LOWER MEMBER INKS THE NAME, derived rather than listed: `[1,2]` takes `--bracket-1`.
  it("inks the name from the range's lower member", () => {
    draw("1,2");
    expect(screen.getByTestId("verdict-name").getAttribute("style")).toContain("var(--bracket-1)");
  });

  it("dates the reading under the name", () => {
    draw("3");
    expect(screen.getByTestId("verdict-analyzed").textContent).toBe("analyzed a moment ago");
  });
});

describe("analyzedWhen", () => {
  const at = new Date("2026-09-18T12:00:00Z");
  const after = (ms: number) => new Date(at.getTime() + ms);
  it("is a moment, then minutes, then the short date at the hour", () => {
    expect(analyzedWhen(at, after(30_000))).toBe(deckAnalysisCopy.panel.justNow);
    expect(analyzedWhen(at, after(60_000))).toBe("1 minute ago");
    expect(analyzedWhen(at, after(59 * 60_000))).toBe("59 minutes ago");
    expect(analyzedWhen(at, after(60 * 60_000))).toBe("Sep 18");
  });
});

describe("the sub-line", () => {
  it("asks for intent at the bottom of the low range and the top of the high one", () => {
    draw("1,2");
    expect(screen.getByText(deckAnalysisCopy.verdict.intentLow)).toBeTruthy();
    // ROUND 3 RETIRED THE RINGED `?`: the declaration's own chips ask the question now.
    expect(screen.queryByText("?")).toBeNull();
  });

  // Both forms are in the DOM and exactly one is displayed; `display:none` is not announced, so
  // a screen reader hears one sentence rather than two.
  it("carries a narrower sentence for the phone on the high range", () => {
    draw("4,5");
    expect(screen.getByText(deckAnalysisCopy.verdict.intentHigh)).toBeTruthy();
    expect(screen.getByText(deckAnalysisCopy.verdict.intentHighShort)).toBeTruthy();
  });

  it("says what ruled the bracket below out, and counts it in words", () => {
    draw("5");
    expect(
      screen.getByText(sentence("One mass land denial card, and High-Power allows none at all. Nothing else in the 99 reaches further.")),
    ).toBeTruthy();
  });

  it("says `none at all` where the bracket below allows none", () => {
    for (const key of ["3", "5"] as const) {
      const { unmount } = render(<VerdictBlock analyzedAt={new Date().toISOString()} {...drawn(key)} />);
      expect(screen.getByText(/allows none at all/)).toBeTruthy();
      expect(screen.queryByText(/allows only/)).toBeNull();
      unmount();
    }
  });

  it("reads a one-rule deck as its count in words", () => {
    draw("3");
    expect(
      screen.getByText(sentence("Two game changers, and Battlecruiser allows none at all. Nothing else in the 99 reaches further.")),
    ).toBeTruthy();
  });

  // BOTH RULES, each with its own allowance: one shared "only three" would be wrong for the game changers.
  it("reads a deck past two different limits as one sentence per rule", () => {
    draw("5-two-limits", "5");
    expect(
      screen.getByText(sentence("Seven game changers, and High-Power allows only six. Four fast mana cards, and High-Power "
        + "allows only three. Nothing else in the 99 reaches further.")),
    ).toBeTruthy();
  });

  it("asks for intent on a two-card combo, whatever its tutors reach", () => {
    draw("4,5-combo", "4,5");
    expect(screen.getByText(deckAnalysisCopy.verdict.intentHigh)).toBeTruthy();
  });

  it("draws no ringed glyph on an exact reading", () => {
    draw("3");
    expect(screen.queryByText("?")).toBeNull();
  });
});

describe("the population line", () => {
  const withPopulation = (counts: Parameters<typeof population>[0], of: "commander" | "pair" = "commander") => {
    const profile = deckProfile({ population: population(counts, of) });
    render(<VerdictBlock analyzedAt={new Date().toISOString()} verdict={slotDeck(profile)} profile={profile} />);
  };

  it("carries the denominator inside the sentence", () => {
    withPopulation({ "1": 400, "2": 991 });
    expect(screen.getByText(deckAnalysisCopy.population.label)).toBeTruthy();
    expect(
      screen.getByText(
        (_, node) =>
          node?.textContent ===
          "Of the 1,391 Myrel, Shield of Argive decks that declared a bracket, 400 said Exhibition.",
      ),
    ).toBeTruthy();
  });

  // ABSENT, NEVER ZERO. A zero reads as "nobody plays this", which is a different and false
  // claim — and 27 commanders are in the first case.
  it("reports absent rather than zero where EDHREC has no declarations", () => {
    const profile = deckProfile();
    render(<VerdictBlock analyzedAt={new Date().toISOString()} verdict={slotDeck(profile)} profile={profile} />);
    expect(
      screen.getByText("EDHREC has no declared brackets for Myrel, Shield of Argive."),
    ).toBeTruthy();
  });

  // A bracket nobody chose really is zero OF a known total, which is not the same as an absent
  // population — so this one prints the figure rather than the absent line.
  it("prints a zero for a bracket nobody chose, inside a known total", () => {
    withPopulation({ "2": 12 });
    expect(
      screen.getByText(
        (_, node) =>
          node?.textContent ===
          "Of the 12 Myrel, Shield of Argive decks that declared a bracket, 0 said Exhibition.",
      ),
    ).toBeTruthy();
  });

  it("names both commanders over a pair row", () => {
    const profile = deckProfile({
      cards: [COMMANDER, PARTNER],
      commanderOracleIds: [COMMANDER.oracleId, PARTNER.oracleId],
      population: population({ "1": 5 }, "pair"),
    });
    render(<VerdictBlock analyzedAt={new Date().toISOString()} verdict={slotDeck(profile)} profile={profile} />);
    expect(screen.getByText(/Myrel, Shield of Argive and Tymna the Weaver decks/)).toBeTruthy();
  });
});

// Small items 5 (`Precon-Overview` §2 and §3): a reading of v0, the precon's own list, says it came
// from the precon list, and the first edit stales it exactly as any reading, gaining the shipped tail.
describe("the date line over a precon start's reading", () => {
  const at = new Date("2026-10-27T15:00:00Z");
  const now = new Date("2026-10-28T09:00:00Z");
  it("reads Analysis from the precon list, with the reading's date, while it is fresh", () => {
    expect(analyzedLine(at, now, true, 0)).toBe("Analysis from the precon list · Oct 27");
  });
  it("gains before your changes once an edit stales it", () => {
    expect(analyzedLine(at, now, false, 0)).toBe("Analysis from the precon list · Oct 27, before your changes");
  });
  it("leaves every other reading as shipped: pinned, stale and asked", () => {
    expect(analyzedLine(at, now, true, 1)).toBe("analyzed with version 1 · Oct 27");
    expect(analyzedLine(at, now, false, 1)).toBe("analyzed Oct 27, before your changes");
    expect(analyzedLine(at, now, true, null)).toBe("analyzed Oct 27");
  });
  it("draws it in the verdict's head", () => {
    render(<VerdictBlock analyzedAt={at.toISOString()} versionNumber={0} {...drawn("3")} />);
    expect(screen.getByTestId("verdict-analyzed").textContent).toMatch(/^Analysis from the precon list · [A-Z][a-z]{2} \d{1,2}(, \d{4})?$/);
  });
});
