import { describe, it, expect } from "vitest";
import { deckNoticesCopy } from "../../lib/copy/notices";
import { render, screen } from "@testing-library/react";
import { CollectionMarkKey } from "./collection-mark-key";
import { CARD_FACTS, cardFactName } from "../../lib/copy/card-mark";
import { comboAwarenessCopy } from "../../lib/copy/combo-awareness";
import { availabilityCopy } from "../../lib/copy/availability";
import { foilMarkCopy } from "../../lib/copy/foil-mark";
import { KEY_BOX } from "../decks/mark-key";
import { KEY_DIAMOND_BOX_PX, KEY_DIAMOND_OVER_PX } from "../ui/availability-marker";

describe("the collection mark key", () => {
  // Keys addendum K0: boxed by default; Settings' spares section opts out because its own panel is the box.
  it("sits in the key box by default and drops it with boxed={false}", () => {
    const { unmount } = render(<CollectionMarkKey />);
    expect(screen.getByRole("group").parentElement!.className).toBe(KEY_BOX);
    unmount();
    render(<CollectionMarkKey boxed={false} />);
    expect(screen.getByRole("group").parentElement!.className).not.toContain("border-[color:var(--border)]");
  });

  // Every fact plus the combo clause, asserted by NAME rather than by count — a count of 5
  // still passes if any one of them were silently swapped for something else.
  it("decodes every fact and the combo clause", () => {
    render(<CollectionMarkKey />);
    for (const fact of CARD_FACTS) expect(screen.getByText(cardFactName(fact))).toBeTruthy();
    expect(screen.getByText(comboAwarenessCopy.keyWord)).toBeTruthy();
  });

  // Unconditional (Hugh, 2026-10-03): the desktop key matches the phone's, even though the
  // desktop grid tile's chip spells the availability state out in words too. One key, one
  // mount, not a phone instance and a separate desktop one.
  it("decodes the three availability states, using the filter's own labels", () => {
    render(<CollectionMarkKey />);
    expect(screen.getByText(availabilityCopy.collection.filterSoft)).toBeTruthy();
    expect(screen.getByText(availabilityCopy.collection.filterHard)).toBeTruthy();
    expect(screen.getByText(availabilityCopy.collection.filterOver)).toBeTruthy();
  });

  // Found by Copilot's round-5 review: a CSS `transform` never affects layout, so the bare
  // rotated glyph (its unrotated CSS side) reserved less flex space than it PAINTS, shrinking
  // `MarkKey`'s shared 5px sample-to-word gap and misaligning the soft/hard samples against the
  // wider over one. Each sample's own wrapper must reserve its true visual size.
  it("reserves each availability sample's own full bounding box, not its unrotated CSS size", () => {
    render(<CollectionMarkKey />);
    // `MarkKey` wraps each sample in its own `aria-hidden` span, so the box is one level
    // deeper than the word's immediate previous sibling.
    const softSample = screen.getByText(availabilityCopy.collection.filterSoft)
      .previousElementSibling!.firstElementChild as HTMLElement;
    const overSample = screen.getByText(availabilityCopy.collection.filterOver)
      .previousElementSibling!.firstElementChild as HTMLElement;
    expect(softSample.style.width).toBe(`${KEY_DIAMOND_BOX_PX}px`);
    expect(softSample.style.height).toBe(`${KEY_DIAMOND_BOX_PX}px`);
    expect(overSample.style.width).toBe(`${KEY_DIAMOND_OVER_PX}px`);
    expect(overSample.style.height).toBe(`${KEY_DIAMOND_BOX_PX}px`);
  });

  // Hugh's ruling, 2026-10-03 follow-up: the key's three commitment samples draw at 8px,
  // smaller than the chip's own `big` 11.3px scale, so they sit with the key's other 16x16
  // marks rather than reading larger. `size="key"` on `AvailabilityGlyphBox` is the only call
  // site that passes it — this pins the choice rather than its downstream box math, which the
  // test above already covers.
  //
  // Copilot round 2 (CONFIRMED): the first version read its expected value off the production
  // constant (so changing that constant would still pass) and checked only the soft sample (so
  // dropping `size="key"` from hard or over alone would too). Pinned to the literal 8 here, and
  // every sample checked — `.rotate-45` is the diamond's own class, present on the soft/hard
  // sample's single diamond and on BOTH of the over sample's two diamonds, so a selector that
  // finds zero or more than expected is itself a finding.
  it("draws the three commitment samples' diamonds at 8x8, not the chip's ~11.3x11.3 big one", () => {
    render(<CollectionMarkKey />);
    const diamondSides = (labelText: string) => {
      const box = screen.getByText(labelText).previousElementSibling!.firstElementChild as HTMLElement;
      return [...box.querySelectorAll<HTMLElement>(".rotate-45")].map((el) => [el.style.width, el.style.height]);
    };
    expect(diamondSides(availabilityCopy.collection.filterSoft)).toEqual([["8px", "8px"]]);
    expect(diamondSides(availabilityCopy.collection.filterHard)).toEqual([["8px", "8px"]]);
    expect(diamondSides(availabilityCopy.collection.filterOver)).toEqual([
      ["8px", "8px"],
      ["8px", "8px"],
    ]);
  });

  it("keeps every entry in one group", () => {
    render(<CollectionMarkKey />);
    expect(screen.getAllByRole("group")).toHaveLength(1);
    expect(screen.getByText(availabilityCopy.collection.filterSoft).closest('[role="group"]')).toBe(
      screen.getByText(availabilityCopy.collection.filterHard).closest('[role="group"]'),
    );
  });

  // Found by Copilot's round-1 review of #1225: nothing here pinned the phone column count,
  // so reverting `phoneColumns={3}` back to `2` (the value this surface shipped with for one
  // round) would leave the suite green. 3, matching the phone grid's own 3 columns — 2 left
  // every entry sitting in the grid's left two-thirds, reading as the whole key shifted left
  // of the card grid above and below it.
  it("lays the key out in the phone grid's own 3 columns", () => {
    render(<CollectionMarkKey />);
    const group = screen.getByRole("group");
    expect(group.className).toMatch(/(^|\s)grid grid-cols-3/);
  });
});

describe("the collection mark key's foil entry", () => {
  it("is one unconditional entry, for foil and etched alike", () => {
    render(<CollectionMarkKey />);
    expect(screen.getByText(foilMarkCopy.key)).toBeTruthy();
  });
});

describe("the collection mark key's not legal entry (banned mark handoff, B4)", () => {
  // Last (Hugh, 2026-12-18): first, it pushed the nine others a cell along the 3-column phone grid.
  it("glosses the ! unconditionally, as the last entry", () => {
    render(<CollectionMarkKey />);
    const words = [...screen.getByRole("group").children].map((entry) => entry.lastElementChild!.textContent);
    expect(words).toHaveLength(10);
    expect(words.at(-1)).toBe(deckNoticesCopy.card.key);
  });
});
