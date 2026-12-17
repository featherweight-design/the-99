// The swap (Rule 0 plan PR 7a; boards S1, S2, S6, W1, W2): the offer on the viewer's own flagged seat only, one press
// seats a deck with no confirm, the shared toast with Undo, the read's own lines, and a refusal said aloud.
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ refresh: vi.fn(), seen: vi.fn(async () => true), swap: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: m.refresh }) }));
vi.mock("../../app/friends/table/actions", () => ({ markTableSeen: m.seen, markSeatNoticeSeenAction: async () => true, swapSeatDeckAction: m.swap }));
vi.mock("../../app/friends/table/result-actions", () => ({ gameLoggedAction: vi.fn(async () => null) }));
vi.mock("../../app/friends/table/setup-actions", () => ({ loadTableSetupAction: vi.fn(), loadFriendsTableSeatsAction: vi.fn(), reseatTableAction: vi.fn(), closeTableAction: vi.fn() }));

import { ruleZeroCopy as copy } from "../../lib/copy/rule-zero";
import { plain } from "../../lib/person-name/testing";
import { TABLES, VIEWER_DECK_ID } from "../../lib/social/rule-zero-fixtures";
import type { TableView } from "../../lib/social/rule-zero-table";
import { TableBody } from "./table-body";
import { TableLive } from "./table-live";
import { named } from "../../lib/person-name/mint";
import { ART_CROP_TRIM } from "../ui/art-crop-trim";

/** An art_crop img trimmed by `ART_CROP_TRIM`: its box is the size container and the img is lifted by the shared lift. */
const expectTrimmed = (img: HTMLImageElement) => {
  expect(img.parentElement).toHaveClass(ART_CROP_TRIM.box);
  expect(img.style.marginTop.replace(/\s/g, "")).toBe(String(ART_CROP_TRIM.img.marginTop).replace(/\s/g, ""));
  expect(img.style.alignSelf).toBe("flex-start");
};
const imgOf = (src: string) => document.querySelector<HTMLImageElement>(`img[src="${src}"]`)!;

const AT = new Date("2026-10-16T21:40:00Z");
const s = copy.swap;
// A first look: nothing recorded yet, so the own lines come from the swap the page made, not from `seenAt`.
const S1: TableView = { ...TABLES.S1, seenAt: null };
const seatOf = (name: string) => screen.getByRole("article", { name: name === "You" ? plain(copy.seat.label(null)) : `${name}’s seat` });
const readCard = () => screen.getByTestId("read-card");

describe("the seats' and the offer's art", () => {
  // Every seat's deck art and every offered deck's art is an art_crop and takes ArtWash's top trim (#2890). The blurred
  // wash behind a seat draws the same crop at 30px blur and is left alone.
  it("trims the top of each seat's and each offered deck's art_crop, and not the blurred wash", () => {
    const [first, ...rest] = S1.offer;
    render(<TableLive initial={{ ...S1, offer: [{ ...first, artCropUri: "https://x/offer-crop.jpg" }, ...rest] }} now={AT} />);
    expectTrimmed(imgOf("https://x/offer-crop.jpg"));
    const seatArt = Array.from(document.querySelectorAll<HTMLImageElement>('img[src*="/art/"]'));
    const sharp = seatArt.filter((i) => !i.className.includes("blur"));
    expect(sharp.length).toBeGreaterThan(0);
    for (const i of sharp) expectTrimmed(i);
    for (const i of seatArt.filter((i) => i.className.includes("blur"))) expect(i.style.marginTop).toBe("");
  });
});

/** The table after the viewer seats Sai Thopters: their seat holds it, changed a moment after the visit looked. */
function swappedTo(view: TableView, name: string, deckId: string): TableView {
  return {
    ...view,
    offer: [],
    viewerDeckId: deckId,
    seats: view.seats.map((x) => (x.you && x.deck ? { ...x, changedAt: new Date(AT.getTime() + 60_000), deck: { ...x.deck, deckId, name } } : x)),
  };
}

beforeEach(() => {
  // No poll answers: these tests are about the swap.
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("Closer to the table (S1, S6, W1)", () => {
  it("sits under the viewer's own flagged seat, nearest first, and nowhere else", () => {
    render(<TableLive initial={S1} now={AT} />);
    const offer = within(seatOf("You")).getByRole("region", { name: s.title });
    expect(within(offer).getAllByRole("button", { name: new RegExp(`^${s.swapIn}`) }).map((b) => b.getAttribute("aria-label"))).toEqual([
      `${s.swapIn}: Sai Thopters`,
      `${s.swapIn}: Jace Clones`,
    ]);
    expect(screen.getAllByTestId("seat-offer")).toHaveLength(1);
    expect(within(seatOf("Colin")).queryByTestId("seat-offer")).toBeNull();
  });

  it("closes the read's sentence on the viewer's nearer decks, one or many", () => {
    render(<TableLive initial={S1} now={AT} />);
    expect(readCard().textContent).toContain(copy.read.closer(2));
    cleanup();
    render(<TableLive initial={{ ...TABLES.S6, seenAt: AT }} now={AT} />);
    expect(readCard().textContent).toContain(copy.read.closer(1));
  });

  it("draws an unanswered range's marks alone on a phone, with its name for a screen reader", () => {
    const [first, ...rest] = S1.offer;
    render(<TableLive initial={{ ...S1, offer: [{ ...first, permits: [1, 2], answered: null }, ...rest] }} now={AT} />);
    const row = within(screen.getByTestId("seat-offer")).getByRole("button", { name: `${s.swapIn}: ${first.name}` }).parentElement!;
    expect(within(row).getByTestId("offer-chip-marks").textContent).toBe("");
    expect(within(row).getAllByText("Exhibition or Battlecruiser").length).toBe(2);
  });

  it("draws nothing when no deck is nearer, and the flag stays", () => {
    render(<TableLive initial={{ ...S1, offer: [] }} now={AT} />);
    expect(screen.queryByTestId("seat-offer")).toBeNull();
    expect(within(seatOf("You")).getByText(copy.seat.above)).toBeTruthy();
    expect(readCard().textContent).not.toContain(copy.read.closer(2));
  });
});

describe("Swap in (S2, W2)", () => {
  it("seats it with one press, redraws from the answer, says so, and Undo puts the old deck back", async () => {
    m.swap.mockResolvedValueOnce({ ok: true, view: swappedTo(S1, "Sai Thopters", "deck-viewer-sai") });
    render(<TableLive initial={S1} now={AT} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: `${s.swapIn}: Sai Thopters` })));
    expect(m.swap).toHaveBeenCalledWith(S1.tableId, "deck-viewer-sai");
    // The read says it in place of its sentence; the seat carries this visit's change; the offer is gone.
    expect(readCard().textContent).toContain(plain(copy.read.youSwapped("Sai Thopters")));
    expect(within(seatOf("You")).getByTestId("changed")).toBeTruthy();
    expect(screen.queryByTestId("seat-offer")).toBeNull();
    // The answer is a fresh read of the table: it stamps `updated` as a check does (no check answers in this test).
    expect(readCard().textContent).toMatch(/updated \d{1,2}:\d{2} [ap]m/);
    const toast = screen.getByRole("status");
    expect(toast.textContent).toContain(s.toast("Sai Thopters"));
    m.swap.mockResolvedValueOnce({ ok: true, view: S1 });
    await act(async () => fireEvent.click(within(toast).getByRole("button", { name: s.undo })));
    expect(m.swap).toHaveBeenLastCalledWith(S1.tableId, VIEWER_DECK_ID);
    expect(screen.queryByRole("status")).toBeNull();
    // Undone: the seat and the read are as they were.
    expect(within(seatOf("You")).queryByTestId("changed")).toBeNull();
    expect(readCard().textContent).not.toContain(plain(copy.read.youSwapped("Sai Thopters")));
  });

  it("drops a check that was in flight when the swap landed, so the old deck never draws again", async () => {
    let answer: (r: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((r) => (answer = r))));
    m.swap.mockResolvedValueOnce({ ok: true, view: swappedTo(S1, "Sai Thopters", "deck-viewer-sai") });
    render(<TableLive initial={S1} now={AT} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: `${s.swapIn}: Sai Thopters` })));
    // The arrival check, started before the swap, answers with the table as it was.
    await act(async () => answer(new Response(JSON.stringify({ kind: "open", view: S1 }), { status: 200 })));
    expect(within(seatOf("You")).getByText("Sai Thopters")).toBeTruthy();
    expect(screen.queryByTestId("seat-offer")).toBeNull();
    // The swap stood in for the dropped check: the visit's baseline is set and what it shows is recorded as seen.
    expect(m.seen).toHaveBeenCalledWith(S1.tableId, S1.revision.toISOString());
  });

  it("keeps a newer check's table when the swap answers with an older one", async () => {
    let answer: (r: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((r) => (answer = r))));
    let swapped: (v: { ok: true; view: TableView }) => void = () => {};
    m.swap.mockReturnValueOnce(new Promise((r) => (swapped = r)));
    render(<TableLive initial={S1} now={AT} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: `${s.swapIn}: Sai Thopters` })));
    // Another player changes deck after the action read the table; the check sees both changes and answers first.
    const later = new Date(AT.getTime() + 120_000);
    const mine = swappedTo(S1, "Sai Thopters", "deck-viewer-sai");
    const newer: TableView = {
      ...mine,
      revision: later,
      seats: mine.seats.map((x) => (plain(x.displayName) === "Colin" && x.deck ? { ...x, changedAt: later, deck: { ...x.deck, name: named("Colin's Other Deck") } } : x)),
    };
    await act(async () => answer(new Response(JSON.stringify({ kind: "open", view: newer }), { status: 200 })));
    await act(async () => swapped({ ok: true, view: mine }));
    expect(within(seatOf("Colin")).getByText("Colin's Other Deck")).toBeTruthy();
    expect(within(seatOf("You")).getByText("Sai Thopters")).toBeTruthy();
  });

  it("holds an older toast's Undo while a newer swap is still in flight", async () => {
    // The first swap lands on a deck that still leaves the seat flagged, so the offer stays.
    const first = { ...swappedTo(S1, "Jace Clones", "deck-viewer-jace"), offer: S1.offer };
    m.swap.mockResolvedValueOnce({ ok: true, view: first });
    render(<TableLive initial={S1} now={AT} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: `${s.swapIn}: Jace Clones` })));
    const undo = within(screen.getByRole("status")).getByRole("button", { name: s.undo });
    m.swap.mockImplementationOnce(() => new Promise(() => {}));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: `${s.swapIn}: Sai Thopters` })));
    await act(async () => fireEvent.click(undo));
    expect(m.swap).toHaveBeenCalledTimes(2);
  });

  it("says the swap on a read that leaves a seat out, and keeps what it leaves out", () => {
    // T8 leaves two seats out (86 and 101 cards); the viewer's own seat swapped this visit.
    const deck = TABLES.T8.viewerDeckId!;
    render(<TableBody view={TABLES.T8} now={AT} swappedTo={deck} />);
    const said = readCard().querySelector("p")?.textContent ?? "";
    const you = TABLES.T8.seats.find((x) => x.you)!.deck!.name;
    expect(said.startsWith(plain(copy.read.youSwapped(you)))).toBe(true);
    expect(said).toContain("87 of 100");
  });

  it("says the swap above Since you looked", async () => {
    const colinMoved: TableView = {
      ...S1,
      seenAt: AT,
      seats: S1.seats.map((x) => (plain(x.displayName) === "Colin" ? { ...x, changedAt: new Date(AT.getTime() + 30_000) } : x)),
    };
    m.swap.mockResolvedValueOnce({ ok: true, view: { ...swappedTo(colinMoved, "Sai Thopters", "deck-viewer-sai") } });
    render(<TableLive initial={colinMoved} now={AT} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: `${s.swapIn}: Sai Thopters` })));
    expect(within(readCard()).getByTestId("since")).toBeTruthy();
    expect(readCard().textContent).toContain(plain(copy.read.youSwapped("Sai Thopters")));
  });

  it("says a refused swap aloud and keeps the table as it was", async () => {
    m.swap.mockResolvedValueOnce({ ok: false });
    render(<TableLive initial={S1} now={AT} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: `${s.swapIn}: Jace Clones` })));
    expect(screen.getByRole("alert").textContent).toContain(s.failed);
    expect(screen.getByTestId("seat-offer")).toBeTruthy();
  });

});
