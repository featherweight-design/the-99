import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TUTOR_DETECTION } from "../../lib/bracket/rules";
import { BRACKET_RULES_SOURCE, SPELLBOOK_SOURCE } from "../../lib/bracket/sources";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import { CardDetailProvider } from "../cards/card-detail-provider";
// The modal is loaded on demand; loaded here, after the mocks, a press draws it in the same tick.
await (await import("../cards/card-detail-provider")).warmCardModal();
import { ProvenanceOpener } from "./provenance-panel";
import { howItWorksCopy } from "../../lib/copy/about";

const copy = deckAnalysisCopy;

/** A sentence whose figures sit in their own spans: matched by the paragraph's whole text. */
const sentence = (text: string) => screen.getByText((_, el) => el?.tagName === "P" && el.textContent === text);

function draw() {
  render(
    <CardDetailProvider fetchCard={async () => null}>
      <ProvenanceOpener />
    </CardDetailProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: new RegExp(copy.provenance.toggle) }));
}

describe("the provenance opener", () => {
  // 3c: an opener with the tab's arrow, and a sheet titled by what was pressed.
  it("opens a sheet named by its opener, and closes it", () => {
    render(
      <CardDetailProvider fetchCard={async () => null}>
        <ProvenanceOpener />
      </CardDetailProvider>,
    );
    const opener = screen.getByRole("button", { name: new RegExp(copy.provenance.toggle) });
    expect(opener.getAttribute("aria-haspopup")).toBe("dialog");
    expect(screen.queryByText(copy.provenance.leadHead)).toBeNull();
    fireEvent.click(opener);
    const sheet = screen.getByRole("dialog", { name: copy.provenance.toggle });
    expect(within(sheet).getByText(copy.provenance.leadHead)).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: copy.sheets.closeProvenance }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("draws five rows, and a misses line on every one but game changers", () => {
    draw();
    // Each term is its row's name, then its method tags.
    const names = [deckAnalysisCopy.climb.ruleNames.gameChangers, deckAnalysisCopy.climb.ruleNames.massLandDenial, deckAnalysisCopy.climb.ruleNames.extraTurns, deckAnalysisCopy.climb.ruleNames.twoCardCombos, "Tutors"];
    const terms = screen.getAllByRole("term");
    expect(terms).toHaveLength(names.length);
    terms.forEach((t, i) => expect(t.textContent!.startsWith(names[i]), names[i]).toBe(true));
    expect(sentence(copy.detection.extraTurns.misses)).toBeTruthy();
    expect(sentence(copy.detection.combos.misses)).toBeTruthy();
  });

  // Brief §5.5: the tutor row states its measured basis, and the size of the set it was measured on.
  it("gives tutors a row with the measured basis and the size of the set", () => {
    draw();
    expect(sentence(copy.detection.tutors.from).textContent).toContain(TUTOR_DETECTION.basis);
    expect(sentence(copy.detection.tutors.misses).textContent).toContain(String(TUTOR_DETECTION.tutors));
  });

  // The rules are a blog post and can move, so the row links the post and dates the last read.
  it("links the published rules and Spellbook, and dates when the rules were checked", () => {
    draw();
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual([BRACKET_RULES_SOURCE.url, SPELLBOOK_SOURCE.url]);
    expect(screen.getByText(copy.provenance.rulesChecked("Sep 22, 2026"))).toBeTruthy();
  });

  // About's "How the app reaches its answers" (Hugh, 2026-09-28): the tags appear here too.
  it("tags each row with how its count is reached", () => {
    draw();
    const tags = screen.getAllByRole("term").map((t) =>
      [...t.querySelectorAll("[data-method]")].map((el) => el.getAttribute("data-method")),
    );
    expect(tags).toEqual([["list"], ["rules", "decks"], ["rules", "decks"], ["decks"], ["rules"]]);
    expect(screen.getAllByRole("term")[0].textContent).toContain(howItWorksCopy.methods.list.tag);
  });

  // Brief §5.1: the count reads Scryfall's copy of Wizards' list, and the sentence says so.
  it("names Scryfall as what the Game Changer count reads", () => {
    draw();
    expect(sentence(copy.detection.gameChangers.from).textContent).toMatch(/Scryfall/);
  });

  // 8.5 D1: the lead is the outline. Its head, then one intro over each of the three groups, and the
  // old closing sentence is gone.
  it("draws the lead as a head and three group intros", () => {
    draw();
    const p = copy.provenance;
    for (const t of [p.leadHead, p.leadExact, p.leadWorked, p.leadTutors]) expect(sentence(t)).toBeTruthy();
    expect(screen.queryByText(/Here is where each answer comes from/)).toBeNull();
  });

  // 8.5 D3/D4: every box says FROM, every box with a known miss says MIGHT MISS, Game changers has
  // neither a miss well nor a miss kicker, and the closing line is the footer.
  it("kicks every sentence with From, and every miss with Might miss", () => {
    draw();
    expect(screen.getAllByText(copy.provenance.fromKicker)).toHaveLength(5);
    expect(screen.getAllByText(copy.provenance.missesKicker)).toHaveLength(4);
    const gc = document.querySelector('[data-row="gameChangers"]')!;
    expect(within(gc as HTMLElement).queryByText(copy.provenance.missesKicker)).toBeNull();
    expect(screen.getByText(copy.detection.why)).toBeTruthy();
  });

  // 8.5 D5: the declared figures are the spans drawn in mono, and each is a verbatim part of its row's sentences.
  it("draws each declared figure in its own span, and every figure is in its sentences", () => {
    draw();
    for (const d of Object.values(copy.detection).filter((v): v is Extract<typeof v, { figures: readonly string[] }> => typeof v === "object" && "figures" in v)) {
      const text = [d.from, "misses" in d ? d.misses ?? "" : ""].join(" ");
      for (const f of d.figures) {
        expect(text, f).toContain(f);
        expect(screen.getAllByText(f).some((el) => el.tagName === "SPAN" && el.className.includes("font-mono"))).toBe(true);
      }
    }
  });
});
