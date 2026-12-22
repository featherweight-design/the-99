import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatDeckDate, formatShortDeckDate } from "../../lib/decks/format";
import { availabilityCopy } from "../../lib/copy/availability";
import { combosCloseCopy } from "../../lib/copy/combos-close";
import { deckVersioningCopy } from "../../lib/copy/deck-versioning";
import { proxyCopy } from "../../lib/copy/proxies";
import { tokensCopy } from "../../lib/copy/tokens";
import { topOffCopy } from "../../lib/copy/top-off";
import { deckTodo, type TodoFacts } from "../../lib/decks/todo";
import { COMMIT_RECEIPT_HASH, DISCARD_RECEIPT_HASH } from "./draft-announcer";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import type { TodoFootFacts } from "./todo-foot";
import { TOUCH_HIT } from "../ui/touch-hit";

vi.mock("../../app/decks/actions", () => ({ fillDeck: vi.fn(), undoFillPass: vi.fn() }));
const { TodoCard, UnresolvedRow } = await import("./todo-card");
const { ProvenanceLedger } = await import("./provenance-line");
const { undoFillPass } = await import("../../app/decks/actions");

const copy = deckVersioningCopy.todoCard;
const VERSION = deckVersioningCopy.pending.versionLine(2, "Sep 1, 2026");
const QUIET: TodoFacts = { firstRun: false, filled: true, cards: 60, unresolved: 0 };
const FULL: TodoFootFacts = {
  version: { number: 2, committedAt: new Date("2026-09-01T00:00:00Z") },
  proxies: 1,
  provenance: { count: 31, panel: <p>the ledger lines</p> },
  otherDrafts: { count: 4, onOpen: vi.fn() },
};
const NONE: TodoFootFacts = { version: null, proxies: 0, provenance: null, otherDrafts: null };

function draw(foot: TodoFootFacts, facts: TodoFacts = QUIET) {
  return render(
    <TodoCard
      todo={deckTodo(facts)}
      deckName="Big Stompy"
      foot={foot}
      renderRow={(row) => (row.kind === "unresolved" ? <UnresolvedRow count={facts.unresolved} next={row.next} onLook={vi.fn()} /> : null)}
    />,
  );
}

// Each segment carries its own leading `·`, joined by a no-break space (Small items 7, addendum 7).
const JOIN = `${copy.footSeparator}\u00a0`;
const foot = () => document.querySelector("[data-todo-foot]") as HTMLElement;
// jsdom draws no media query, so both forms of a segment are in the DOM. `wide` reads what a viewer from `md` up sees.
const wide = (el: Element) => {
  const clone = el.cloneNode(true) as Element;
  for (const short of clone.querySelectorAll(".md\\:hidden")) short.remove();
  return clone.textContent;
};
const provenance = () => screen.getByRole("button", { name: topOffCopy.ledger.header("31") });
const drafts = () => screen.getByRole("button", { name: availabilityCopy.deckRollup.softFoot(4) });

describe("the to-do card's foot", () => {
  it("holds the combos' place while they are counted, and draws the segment there when they land", () => {
    const waiting = draw({ ...NONE, nearCombosWaiting: true });
    expect(document.querySelector("[data-combos-waiting]")).not.toBeNull();
    expect(document.querySelector("[data-combos-close]")).toBeNull();
    waiting.unmount();
    draw({ ...NONE, nearCombos: { count: 6, onOpen: vi.fn() }, nearCombosWaiting: false });
    expect(document.querySelector("[data-combos-waiting]")).toBeNull();
    expect(document.querySelector("[data-combos-close]")).not.toBeNull();
  });

  it("states version · proxies · provenance · other drafts, in that order, one separator between each", () => {
    draw(FULL, { ...QUIET, unresolved: 2 });
    expect(wide(foot())).toBe(
      [VERSION, proxyCopy.deckHeader.line(1), `${topOffCopy.ledger.header("31")}${copy.disclosureClosed}`, `${availabilityCopy.deckRollup.softFoot(4)}${copy.disclosureClosed}`].join(JOIN),
    );
  });

  // Small items 7, addendum 7: a wrap never leaves a dot dangling at a line end.
  it("puts each separator inside the segment it leads, which never breaks inside", () => {
    draw(FULL, { ...QUIET, unresolved: 2 });
    const segs = [...foot().querySelectorAll(":scope > [data-foot-segment]")];
    expect(segs).toHaveLength(4);
    expect(segs[0].querySelector("[data-foot-separator]")).toBeNull();
    for (const seg of segs.slice(1)) {
      expect(seg).toHaveClass("whitespace-nowrap");
      const dot = seg.firstElementChild!;
      expect(dot).toHaveAttribute("data-foot-separator");
      expect(dot).toHaveAttribute("aria-hidden");
      expect(dot.textContent).toBe(JOIN);
    }
    expect(foot().querySelectorAll(":scope > [data-foot-separator]")).toHaveLength(0);
  });

  // A brew has no version to state (deck messages, A9 and A17: the board's foot reads `No version yet`).
  it("says No version yet on a brew's card, in the version's place, and a committed version wins", () => {
    draw({ ...NONE, noVersion: true }, { ...QUIET, unresolved: 2 });
    expect(wide(foot())).toBe(copy.noVersion);
  });

  it("leaves the quiet strip of a brew silent, as shipped", () => {
    draw({ ...NONE, noVersion: true });
    expect(foot()).toBeNull();
  });

  it("states the version rather than No version yet when both are given", () => {
    draw({ ...FULL, noVersion: true }, { ...QUIET, unresolved: 2 });
    expect(wide(foot())).toContain(VERSION);
    expect(wide(foot())).not.toContain(copy.noVersion);
  });

  it("leaves an absent segment out with no stray separator, and plain facts are not presses", () => {
    draw({ ...NONE, proxies: 2, otherDrafts: { count: 1, onOpen: vi.fn() } }, { ...QUIET, unresolved: 2 });
    expect(wide(foot())).toBe(`${proxyCopy.deckHeader.line(2)}${JOIN}${availabilityCopy.deckRollup.softFoot(1)}${copy.disclosureClosed}`);
    expect(screen.queryByRole("button", { name: proxyCopy.deckHeader.line(2) })).toBeNull();
  });

  // jsdom has no layout, so the structure is what is asserted: the line is a wrapping flex row whose
  // segments are its direct children (beside the zero-height line breaks `useLineStartDots` may show), each carrying the row's vertical
  // padding itself, and nothing takes a negative margin. That is what keeps two presses' hit areas
  // from overlapping when provenance and other drafts land on separate rows.
  it.each([false, true])("lays the line out as padded items with no negative margins (quiet %s)", (quiet) => {
    draw(FULL, quiet ? QUIET : { ...QUIET, unresolved: 2 });
    const line = foot();
    expect(line.className).toContain("flex-wrap");
    expect(line.className).not.toMatch(/(^|\s)(md:)?py-/);
    const pad = quiet ? "py-[10px]" : "py-[9px]";
    // version, proxies, provenance, other drafts: one nowrap segment each (Small items 7, addendum 7), the
    // separator inside the segment it leads. The padded items are the segments' children.
    const segments = [...line.querySelectorAll(":scope > [data-foot-segment]")] as HTMLElement[];
    expect(segments).toHaveLength(4);
    // Every other direct child is a line break, hidden unless a wrap needs it (F1).
    for (const el of [...line.children].filter((c) => !c.hasAttribute("data-foot-segment"))) {
      expect(el).toHaveAttribute("data-foot-break");
      expect((el as HTMLElement).style.display).toBe("none");
    }
    const items = segments.flatMap((seg) => [...seg.children] as HTMLElement[]);
    expect(items).toHaveLength(7);
    for (const item of items) expect(item.className.split(/\s+/)).toContain(pad);
    for (const el of [line, ...line.querySelectorAll("*")]) expect(el.className.toString()).not.toMatch(/(^|\s)(md:)?-m[ty]?-/);
    expect(provenance().parentElement!.parentElement).toBe(line);
    expect(drafts().parentElement!.parentElement).toBe(line);
  });

  it("drops the dot of a segment that wraps, and keeps the dot between segments on one line (F1)", () => {
    // jsdom has no layout: stand in for a phone line that wraps after the second segment.
    const segIndex = (el: HTMLElement) => [...(el.parentElement?.querySelectorAll(":scope > [data-foot-segment]") ?? [])].indexOf(el);
    const top = vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute("data-foot-segment") && segIndex(this) >= 2 ? 40 : 0;
    });
    const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(20);
    try {
      draw(FULL, { ...QUIET, unresolved: 2 });
      const segs = [...foot().querySelectorAll(":scope > [data-foot-segment]")] as HTMLElement[];
      const dot = (i: number) => segs[i].querySelector<HTMLElement>("[data-foot-separator]")!.style.display;
      expect([dot(1), dot(2), dot(3)]).toEqual(["", "none", ""]);
      // Still below without its dot, so no break is needed.
      expect((segs[2].previousElementSibling as HTMLElement).style.display).toBe("none");
    } finally {
      top.mockRestore();
      height.mockRestore();
    }
  });

  it("opens the provenance disclosure inside the card under the line", () => {
    draw(FULL, { ...QUIET, unresolved: 2 });
    // Closed panels are mounted and hidden, and `aria-controls` names them all the while.
    const panel = screen.getByText("the ledger lines").parentElement!;
    expect(panel.id).toBe(provenance().getAttribute("aria-controls"));
    expect(screen.getByText("the ledger lines")).not.toBeVisible();
    fireEvent.click(provenance());
    expect(provenance()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("the ledger lines")).toBeVisible();
    expect(screen.getByRole("region", { name: copy.head("Big Stompy", "complete") })).toContainElement(panel);
    expect(provenance()).toHaveTextContent(copy.disclosureOpen);

    fireEvent.click(provenance());
    expect(provenance()).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("the ledger lines")).not.toBeVisible();
  });

  it("opens the pass sheet from other drafts rather than a panel inside the card (PR 3)", () => {
    const onOpen = vi.fn();
    draw({ ...FULL, otherDrafts: { count: 4, onOpen } }, { ...QUIET, unresolved: 2 });
    expect(drafts()).not.toHaveAttribute("aria-expanded");
    expect(drafts()).toHaveAttribute("aria-haspopup", "dialog");
    fireEvent.click(drafts());
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(availabilityCopy.deckRollup.softBody)).toBeNull();
  });

  // A toggle must not tear the ledger down: its lines hold the undo in flight and the refusal.
  it("keeps an undo in flight, and its refusal, across closing and reopening the ledger", async () => {
    let reject!: (e: Error) => void;
    vi.mocked(undoFillPass).mockImplementation(() => new Promise((_, r) => { reject = r; }));
    const cards = [{ oracleId: "a", name: "Card a", typeLine: "Artifact", cardTypeGroup: "Artifacts", role: "ramp", owned: true, quantity: 1, auto: true, availability: null } as DeckDetailCard];
    const pass = { id: "p1", kind: "top_off" as const, ordinal: 1, number: 1, createdAt: new Date("2026-01-01"), live: 1, kept: 0, removed: 0, openSlots: 5, liveCards: [{ oracleId: "a", quantity: 1 }] };
    const ledgerPanel = <ProvenanceLedger deckId="d" bodySize={99} cards={cards} total={1} passes={[pass]} onShow={vi.fn()} onAnnounce={vi.fn()} />;
    draw({ ...NONE, provenance: { count: 1, panel: ledgerPanel } }, { ...QUIET, unresolved: 2 });
    const toggle = () => screen.getByRole("button", { name: topOffCopy.ledger.header("1") });
    const undo = () => screen.getByRole("button", { name: topOffCopy.ledger.undoAria("1", topOffCopy.ledger.passLabel("1")) });

    fireEvent.click(toggle());
    fireEvent.click(undo());
    expect(undo()).toHaveAttribute("aria-busy", "true");
    fireEvent.click(toggle());
    fireEvent.click(toggle());
    expect(undo()).toHaveAttribute("aria-busy", "true");

    await act(async () => reject(new Error("network")));
    expect(screen.getByText(topOffCopy.ledger.undoFailed)).toBeVisible();
    expect(undo()).not.toHaveAttribute("aria-busy");
  });

  it("closes a disclosure whose segment left, so it does not come back open", () => {
    const view = draw(FULL, { ...QUIET, unresolved: 2 });
    fireEvent.click(provenance());
    view.rerender(<TodoCard todo={deckTodo({ ...QUIET, unresolved: 2 })} deckName="Big Stompy" foot={{ ...FULL, provenance: null }} renderRow={() => null} />);
    view.rerender(<TodoCard todo={deckTodo({ ...QUIET, unresolved: 2 })} deckName="Big Stompy" foot={FULL} renderRow={() => null} />);
    expect(provenance()).toHaveAttribute("aria-expanded", "false");
  });
});

describe("the quiet strip", () => {
  it("is the foot alone with nothing to do: no head, no count, no card", () => {
    draw({ ...NONE, version: FULL.version });
    expect(screen.getByText(VERSION)).toBeInTheDocument();
    expect(screen.queryByText(/^Before /)).toBeNull();
    expect(screen.queryByText(copy.count(0))).toBeNull();
    expect(screen.queryByRole("region")).toBeNull();
    // Not the card: no card shell, the strip's full-bleed ground instead.
    expect(document.querySelector("[data-todo-card]")).toBeNull();
    const strip = foot().parentElement!;
    expect(strip.className).not.toContain("rounded-[12px]");
    expect(strip.className).toContain("[border-bottom:1px_solid_var(--border)]");
  });

  it("is the card, shell and all, once there is a row", () => {
    draw({ ...NONE, version: FULL.version }, { ...QUIET, unresolved: 2 });
    expect(document.querySelector("[data-todo-card]")).toContainElement(foot());
    expect(foot().parentElement!.className).toContain("rounded-[12px]");
  });

  it("keeps an open disclosure when the last row leaves", () => {
    const view = draw(FULL, { ...QUIET, unresolved: 2 });
    fireEvent.click(provenance());
    view.rerender(<TodoCard todo={deckTodo(QUIET)} deckName="Big Stompy" foot={FULL} renderRow={() => null} />);
    expect(screen.getByText("the ledger lines")).toBeVisible();
  });

  it("is absent when there is nothing to do and nothing to state", () => {
    const { container } = draw(NONE);
    expect(container).toBeEmptyDOMElement();
  });
});

// Moved from PendingBanner: a commit or a discard navigates here, which leaves focus on the body.
// The version line is the answer the reader came back for, so it takes focus off the hash.
describe("the version segment", () => {
  it.each([COMMIT_RECEIPT_HASH, DISCARD_RECEIPT_HASH])("takes focus when %s lands it here, and drops the hash", (hash) => {
    history.replaceState(null, "", `/decks/d${hash}`);
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    draw({ ...NONE, version: FULL.version });
    // The page has just been put at its top: the focus must not scroll it off again.
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    focus.mockRestore();
    expect(document.activeElement).toBe(screen.getByText(VERSION).closest("[tabindex]"));
    expect(window.location.hash).toBe("");
  });

  it("leaves focus alone on a version nobody just committed", () => {
    history.replaceState(null, "", "/decks/d");
    draw({ ...NONE, version: FULL.version });
    expect(document.activeElement).toBe(document.body);
  });
});

// Combos one piece away (combos close, call 1; `Deck-Page.dc.html`): the segment after the version.
describe("the combos-one-piece-away segment", () => {
  const segment = () => document.querySelector("[data-combos-close]") as HTMLElement | null;

  it("draws nothing at zero or with no read", () => {
    const zero = draw({ ...FULL, nearCombos: { count: 0, onOpen: vi.fn() } }, { ...QUIET, unresolved: 2 });
    expect(segment()).toBeNull();
    zero.unmount();
    draw({ ...FULL, nearCombos: null }, { ...QUIET, unresolved: 2 });
    expect(segment()).toBeNull();
  });

  it("says 1 combo or N combos, after the version and before proxies", () => {
    const one = draw({ ...FULL, nearCombos: { count: 1, onOpen: vi.fn() } }, { ...QUIET, unresolved: 2 });
    expect(wide(segment()!)).toBe(`${combosCloseCopy.segment(1)}${combosCloseCopy.caret}`);
    expect(combosCloseCopy.segment(1)).toBe("1 combo one piece away");
    expect(wide(foot())!.startsWith([VERSION, `${combosCloseCopy.segment(1)}${combosCloseCopy.caret}`, proxyCopy.deckHeader.line(1)].join(JOIN))).toBe(true);
    one.unmount();
    draw({ ...FULL, nearCombos: { count: 5, onOpen: vi.fn() } }, { ...QUIET, unresolved: 2 });
    expect(screen.getByRole("button", { name: "5 combos one piece away" })).toBe(segment());
  });

  it("counts toward the quiet strip: a brew with nothing to do but combos still draws it", () => {
    draw({ ...NONE, noVersion: true, nearCombos: { count: 3, onOpen: vi.fn() } });
    expect(foot()).not.toBeNull();
    expect(wide(foot())).toBe(`${combosCloseCopy.segment(3)}${combosCloseCopy.caret}`);
  });

  // The card clips its children (`overflow-hidden`), so a hit reaching past the foot would be cut:
  // in the card the button is itself 44 tall on touch; in the quiet strip `TOUCH_HIT` reaches past.
  it("keeps a whole 44px touch target in the to-do card's foot as well as in the strip", () => {
    const card = draw({ ...FULL, nearCombos: { count: 2, onOpen: vi.fn() } }, { ...QUIET, unresolved: 2 });
    expect(segment()!.className).toContain("[@media(pointer:coarse)]:py-[13px]");
    expect(segment()!.className).not.toContain(TOUCH_HIT);
    card.unmount();
    draw({ ...NONE, nearCombos: { count: 2, onOpen: vi.fn() } });
    expect(segment()!.className).toContain(TOUCH_HIT);
  });

  it("opens the list as a dialog on a press", () => {
    const onOpen = vi.fn();
    draw({ ...NONE, nearCombos: { count: 2, onOpen } });
    expect(segment()!.tagName).toBe("BUTTON");
    expect(segment()).toHaveAttribute("aria-haspopup", "dialog");
    fireEvent.click(segment()!);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

// The deck's Tokens segment (deck tokens, PR 2): after the combos, navigation only.
describe("the tokens segment", () => {
  const segment = () => document.querySelector("[data-tokens-segment]") as HTMLElement | null;
  const words = (count: number, makers: number) => `${tokensCopy.statusLine.segment(count, makers)}${tokensCopy.statusLine.caret}`;

  it("draws nothing at zero or with no read", () => {
    const zero = draw({ ...FULL, tokens: { count: 0, makers: 0, onOpen: vi.fn() } }, { ...QUIET, unresolved: 2 });
    expect(segment()).toBeNull();
    zero.unmount();
    draw({ ...FULL, tokens: null }, { ...QUIET, unresolved: 2 });
    expect(segment()).toBeNull();
  });

  it("says 1 token from 1 card or N tokens from M cards, after the combos and before proxies", () => {
    const one = draw({ ...FULL, nearCombos: { count: 2, onOpen: vi.fn() }, tokens: { count: 1, makers: 1, onOpen: vi.fn() } }, { ...QUIET, unresolved: 2 });
    expect(wide(segment()!)).toBe(words(1, 1));
    expect(tokensCopy.statusLine.segment(1, 1)).toBe("1 token from 1 card");
    expect(wide(foot())!.startsWith([VERSION, `${combosCloseCopy.segment(2)}${combosCloseCopy.caret}`, words(1, 1), proxyCopy.deckHeader.line(1)].join(JOIN))).toBe(true);
    one.unmount();
    draw({ ...FULL, tokens: { count: 4, makers: 7, onOpen: vi.fn() } }, { ...QUIET, unresolved: 2 });
    expect(screen.getByRole("button", { name: tokensCopy.statusLine.segment(4, 7) })).toBe(segment());
    expect(tokensCopy.statusLine.segment(4, 7)).toBe("4 tokens from 7 cards");
  });

  it("counts toward the quiet strip: a brew with nothing to do but tokens still draws it", () => {
    draw({ ...NONE, noVersion: true, tokens: { count: 3, makers: 2, onOpen: vi.fn() } });
    expect(foot()).not.toBeNull();
    expect(wide(foot())).toBe(words(3, 2));
  });

  it("keeps a whole 44px touch target in the strip and in the to-do card's foot", () => {
    const card = draw({ ...FULL, tokens: { count: 2, makers: 2, onOpen: vi.fn() } }, { ...QUIET, unresolved: 2 });
    expect(segment()!.className).toContain("[@media(pointer:coarse)]:py-[13px]");
    card.unmount();
    draw({ ...NONE, tokens: { count: 2, makers: 2, onOpen: vi.fn() } });
    expect(segment()!.className).toContain(TOUCH_HIT);
  });

  it("lands on the Tokens group on a press, and is a plain button, not a dialog", () => {
    const onOpen = vi.fn();
    draw({ ...NONE, tokens: { count: 2, makers: 2, onOpen } });
    expect(segment()!.tagName).toBe("BUTTON");
    expect(segment()).not.toHaveAttribute("aria-haspopup");
    fireEvent.click(segment()!);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

// Below `md` the strip uses short forms so it stays on one line; each press keeps its full sentence as its name.
describe("the phone short forms", () => {
  const now = new Date("2026-11-27T12:00:00Z");
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
  });
  afterEach(() => vi.useRealTimers());
  const short = (el: Element) => el.querySelector(".md\\:hidden")!.textContent;

  it("drops the year inside the current year, keeps it for an earlier one", () => {
    const inYear = draw({ ...NONE, version: FULL.version });
    expect(short(screen.getByText(VERSION).closest("[tabindex]")!)).toBe(deckVersioningCopy.pending.versionLineShort(2, formatShortDeckDate(FULL.version!.committedAt)));
    inYear.unmount();
    const earlier = new Date("2025-09-01T00:00:00Z");
    draw({ ...NONE, version: { number: 2, committedAt: earlier } });
    expect(short(document.querySelector("[tabindex]")!)).toBe(deckVersioningCopy.pending.versionLineShort(2, formatDeckDate(earlier)));
  });

  it("draws the short combos and tokens labels, each press named by its full sentence", () => {
    draw({ ...FULL, nearCombos: { count: 5, onOpen: vi.fn() }, tokens: { count: 4, makers: 7, onOpen: vi.fn() } }, { ...QUIET, unresolved: 2 });
    const combos = document.querySelector("[data-combos-close]")!;
    const tokens = document.querySelector("[data-tokens-segment]")!;
    expect(short(combos)).toBe(combosCloseCopy.segmentShort(5));
    expect(short(tokens)).toBe(tokensCopy.statusLine.segmentShort(4));
    // The full form is hidden below `md` and drawn from it: the CSS toggle itself, which jsdom cannot evaluate.
    const full = screen.getByText(tokensCopy.statusLine.segment(4, 7));
    expect(full).toHaveClass("hidden", "md:inline");
    expect(combos).toHaveAttribute("aria-label", combosCloseCopy.segment(5));
    expect(tokens).toHaveAttribute("aria-label", tokensCopy.statusLine.segment(4, 7));
  });
});
