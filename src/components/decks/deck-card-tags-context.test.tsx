// Per-deck card tags on the deck page (handoff `design_handoff_the99_card_tags`, READINESS clarifications 1, 4, 5, 7,
// 9, 10): every press draws at once, a refusal rolls back and says so where error-placement puts it, the By tag groups
// hold while a step is open, Delete's receipt holds Undo, and a fresh read drops what it already holds.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DeckCardTags } from "../../lib/decks/card-tags";
import { deckCardTagsCopy as c } from "../../lib/copy/deck-card-tags";

const { setCardTag, renameDeckTag, deleteDeckTag, restoreDeckTag } = vi.hoisted(() => ({
  setCardTag: vi.fn(), renameDeckTag: vi.fn(), deleteDeckTag: vi.fn(), restoreDeckTag: vi.fn(),
}));
vi.mock("../../app/decks/card-tag-actions", () => ({ setCardTag, renameDeckTag, deleteDeckTag, restoreDeckTag }));

const { DeckCardTagsProvider, useDeckCardTags } = await import("./deck-card-tags-context");
const { useTagsMenuItem, tagMatches } = await import("./deck-card-tags-step");

type Handle = NonNullable<ReturnType<typeof useDeckCardTags>>;
// The handle as the last render saw it, read by the tests through `h`.
const grabbed: { current: Handle | null } = { current: null };
function Grab() {
  const handle = useDeckCardTags()!;
  useEffect(() => {
    grabbed.current = handle;
  });
  return null;
}
const h = new Proxy({} as Handle, { get: (_t, k) => grabbed.current![k as keyof Handle] });

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const DECK = "33333333-3333-4333-8333-333333333333";

const read = (over: Partial<DeckCardTags> = {}): DeckCardTags => ({
  tags: [{ oracleId: A, tag: "Ramp" }, { oracleId: B, tag: "Ramp" }],
  elsewhere: [{ tag: "Stax", decks: 3 }],
  ...over,
});

function draw(r: DeckCardTags = read()) {
  const view = render(<DeckCardTagsProvider deckId={DECK} read={r}><Grab /></DeckCardTagsProvider>);
  return { rerender: (next: DeckCardTags) => view.rerender(<DeckCardTagsProvider deckId={DECK} read={next}><Grab /></DeckCardTagsProvider>) };
}

/** Lets every queued action and its answer run. */
const settle = () => act(async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
});

beforeEach(() => {
  setCardTag.mockReset().mockImplementation(async (_d: string, _o: string, tag: string) => ({ ok: true, tag }));
  renameDeckTag.mockReset().mockImplementation(async (_d: string, _f: string, to: string) => ({ ok: true, tag: to }));
  deleteDeckTag.mockReset().mockImplementation(async (_d: string, tag: string) => ({ ok: true, tag, oracleIds: [A, B] }));
  restoreDeckTag.mockReset().mockImplementation(async (_d: string, tag: string) => ({ ok: true, tag }));
});
afterEach(cleanup);

describe("a tag box", () => {
  it("draws at the press, before the server answers, and sends the tag", async () => {
    let answer!: (v: unknown) => void;
    setCardTag.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    draw();
    act(() => h.toggle(A, "Ramp", false));
    expect(h.tagsOf(A)).toEqual([]);
    expect(h.all).toEqual([{ tag: "Ramp", n: 1 }]);
    expect(setCardTag).not.toHaveBeenCalled();
    await settle();
    expect(setCardTag).toHaveBeenCalledWith(DECK, A, "Ramp", false);
    await act(async () => answer({ ok: true, tag: "Ramp" }));
    expect(h.tagsOf(A)).toEqual([]);
  });

  it("rolls back on a refusal, with the line under its row while the step is open (W1)", async () => {
    setCardTag.mockResolvedValueOnce({ ok: false, message: c.refused });
    draw();
    act(() => h.hold(A));
    act(() => h.toggle(A, "Stax", true));
    expect(h.tagsOf(A)).toEqual(["Ramp", "Stax"]);
    await settle();
    expect(h.tagsOf(A)).toEqual(["Ramp"]);
    expect(h.refusalOf(A)).toEqual({ tag: "Stax", where: "row", message: c.refused, words: "Stax" });
    expect(h.stepOpen(A)).toBe(true);
  });

  it("keeps a refusal for the card's row once the step has closed (W3), and the next press clears it", async () => {
    setCardTag.mockRejectedValueOnce(new Error("lost"));
    draw();
    act(() => h.toggle(A, "Stax", true));
    await settle();
    expect(h.tagsOf(A)).toEqual(["Ramp"]);
    expect(h.refusalOf(A)).toMatchObject({ tag: "Stax", message: c.refused });
    expect(h.stepOpen(A)).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => h.toggle(A, "Ramp", false));
    expect(h.refusalOf(A)).toBeNull();
  });

  it("runs presses on one card in order: a second waits for the first's answer", async () => {
    let first!: (v: unknown) => void;
    setCardTag.mockImplementationOnce(() => new Promise((r) => (first = r)));
    draw();
    act(() => {
      h.toggle(A, "Stax", true);
      h.toggle(A, "Stax", false);
    });
    await settle();
    expect(setCardTag).toHaveBeenCalledTimes(1);
    await act(async () => first({ ok: true, tag: "Stax" }));
    await settle();
    expect(setCardTag).toHaveBeenCalledTimes(2);
    expect(setCardTag).toHaveBeenLastCalledWith(DECK, A, "Stax", false);
  });
});

describe("New tag… and From your other decks", () => {
  it("reuses a spelling case-blind: this deck's first, then another deck's (T4, X2)", async () => {
    draw();
    act(() => h.create(A, "  stax ", "new"));
    expect(h.tagsOf(A)).toEqual(["Ramp", "Stax"]);
    await settle();
    expect(setCardTag).toHaveBeenCalledWith(DECK, A, "Stax", true);
    // A tag the deck now uses leaves From your other decks.
    expect(h.elsewhere).toEqual([]);
    act(() => h.create(B, "RAMP", "new"));
    expect(h.tagsOf(B)).toEqual(["Ramp"]);
  });

  it("says an empty name under the field and sends nothing (W2)", async () => {
    draw();
    act(() => h.create(A, "   ", "new"));
    await settle();
    expect(setCardTag).not.toHaveBeenCalled();
    expect(h.refusalOf(A)).toMatchObject({ where: "new", message: c.emptyField });
  });
});

describe("the By tag groups", () => {
  it("hold while a card's step is open and catch up when it closes (clarification 1)", () => {
    draw();
    act(() => h.hold(A));
    act(() => h.toggle(A, "Stax", true));
    expect(h.tagsOf(A)).toEqual(["Ramp", "Stax"]);
    expect(h.groupTagsOf(A)).toEqual(["Ramp"]);
    expect(h.groupAll.map((t) => t.tag)).toEqual(["Ramp"]);
    act(() => h.release(A));
    expect(h.groupTagsOf(A)).toEqual(["Ramp", "Stax"]);
  });
});

describe("a tag group's ⋮", () => {
  it("Rename merges into an existing tag case-blind (clarification 4)", async () => {
    draw(read({ tags: [{ oracleId: A, tag: "Ramp" }, { oracleId: A, tag: "Fast" }, { oracleId: B, tag: "Fast" }] }));
    act(() => h.rename("Fast", "ramp"));
    expect(h.tagsOf(A)).toEqual(["Ramp"]);
    expect(h.tagsOf(B)).toEqual(["Ramp"]);
    await settle();
    expect(renameDeckTag).toHaveBeenCalledWith(DECK, "Fast", "Ramp");
  });

  it("Delete takes the group away at once and leaves a receipt whose Undo puts it back on the server's cards", async () => {
    deleteDeckTag.mockResolvedValueOnce({ ok: true, tag: "Ramp", oracleIds: [A], dormant: [B] });
    draw();
    act(() => h.remove("Ramp"));
    expect(h.all).toEqual([]);
    expect(screen.getByRole("status").textContent).toContain(c.removed("Ramp", 2));
    await settle();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: c.undo })));
    expect(h.tagsOf(A)).toEqual(["Ramp"]);
    await settle();
    expect(restoreDeckTag).toHaveBeenCalledWith(DECK, "Ramp", [A], [B]);
  });

  it("runs a Delete on the new name after the Rename that made it, and after ticks already out", async () => {
    let renamed!: (v: unknown) => void;
    renameDeckTag.mockImplementationOnce(() => new Promise((r) => (renamed = r)));
    draw();
    act(() => h.rename("Ramp", "Lock"));
    act(() => h.remove("Lock"));
    await settle();
    expect(deleteDeckTag).not.toHaveBeenCalled();
    await act(async () => renamed({ ok: true, tag: "Lock" }));
    await settle();
    expect(deleteDeckTag).toHaveBeenCalledWith(DECK, "Lock");
  });

  it("a refused Delete brings the group back and says so, naming the tag", async () => {
    deleteDeckTag.mockResolvedValueOnce({ ok: false, message: c.deleteRefused("Ramp") });
    draw();
    act(() => h.remove("Ramp"));
    await settle();
    expect(h.all).toEqual([{ tag: "Ramp", n: 2 }]);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain(c.deleteRefused("Ramp"));
  });
});

describe("a fresh read", () => {
  it("drops the answered presses it holds, and keeps one still in flight", async () => {
    let late!: (v: unknown) => void;
    const view = draw();
    act(() => h.toggle(A, "Stax", true));
    await settle();
    setCardTag.mockImplementationOnce(() => new Promise((r) => (late = r)));
    act(() => h.toggle(B, "Stax", true));
    await settle();
    // A fresh read without A's Stax (another tab took it off): the answered op is gone, so the read wins. B's press is
    // still out, so it stays laid on top.
    view.rerender(read({ tags: [{ oracleId: A, tag: "Ramp" }, { oracleId: B, tag: "Ramp" }] }));
    expect(h.tagsOf(A)).toEqual(["Ramp"]);
    expect(h.tagsOf(B)).toEqual(["Ramp", "Stax"]);
    await act(async () => late({ ok: true, tag: "Stax" }));
  });
});

describe("the ⋮ menu's Tags row", () => {
  function Row({ id }: { id: string }) {
    const item = useTagsMenuItem(id);
    return <p data-hint={item?.hint ?? ""}>{item?.label ?? "none"}</p>;
  }
  it("names the first tag the card was given, then +N; and is absent with no tags read (not the reader's deck)", () => {
    render(
      <DeckCardTagsProvider deckId={DECK} read={read({ tags: [{ oracleId: A, tag: "Ramp" }, { oracleId: A, tag: "Draw" }] })}>
        <Row id={A} />
        <Row id={B} />
      </DeckCardTagsProvider>,
    );
    const [a, b] = [...document.querySelectorAll("p")];
    expect(a.textContent).toBe(c.menuRow);
    expect(a.getAttribute("data-hint")).toBe("Ramp +1");
    expect(b.getAttribute("data-hint")).toBe("");
    cleanup();
    render(<DeckCardTagsProvider deckId={DECK} read={null}><Row id={A} /></DeckCardTagsProvider>);
    expect(document.querySelector("p")!.textContent).toBe("none");
  });

  it("narrows by a word's start: ra finds Ramp and Card ramp, not Wheel draw (X3)", () => {
    expect(tagMatches("Ramp", "ra")).toBe(true);
    expect(tagMatches("Card ramp", "ra")).toBe(true);
    expect(tagMatches("Wheel draw", "ra")).toBe(false);
    expect(tagMatches("Anything", "  ")).toBe(true);
  });
});
