import { cardMarkCopy } from "../../lib/copy/card-mark";
// Settings' Spares (menu and Home PR 3): the stepper saves as it changes and puts a failed value back with the shared
// toast; Who sees them lists each friend who sees them, and how, each a link to their page; a kept card is the shipped collection row with a
// ✕ that releases it (and comes back on a failure); Keep a card back keeps a searched card.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  refresh: vi.fn(),
  setMin: vi.fn(),
  keep: vi.fn(),
  release: vi.fn(),
  search: vi.fn(),
}));
// One router for every render, as Next's is: a fresh object each render would re-run every effect that depends on it.
const router = { refresh: m.refresh, push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/settings" }));
vi.mock("../../app/settings/actions", () => ({
  setSpareMinAction: m.setMin,
  keepCardAction: m.keep,
  releaseCardAction: m.release,
  searchSpareCardsAction: m.search,
}));

import { SparesSection } from "./spares-section";
import { collectionRowSpoken } from "../collection/rows-view";
import { spokenManaCost } from "../../lib/copy/card-surfaces";
import { settingsCopy } from "../../lib/copy/settings";
import type { BrowseListCard } from "../../lib/collection/browse";
import { named } from "../../lib/person-name/mint";
import { friendShareCopy } from "../../lib/copy/friend-share";
import type { WhoSees, WhoSeesFriend } from "../../lib/social/spares";
import { bandName } from "../decks/deck-box";

const C = settingsCopy.spares;
const W = friendShareCopy.whoSees;
const NOBODY: WhoSees = { asks: [], direct: [], throughPods: [], pods: [] };
const SOL = "11111111-1111-4111-8111-111111111111";
const card = (over: Partial<BrowseListCard> = {}): BrowseListCard => ({
  oracleId: SOL, name: "Sol Ring", typeLine: "Artifact", manaCost: "{1}", rarity: "uncommon", colorIdentity: [],
  imageUri: null, printedName: null, quantity: 3, setCounts: [["C21", 3]], primarySetCode: "C21", ...over,
});

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("the threshold stepper", () => {
  it("saves each step as it changes", async () => {
    m.setMin.mockResolvedValue({ ok: true });
    render(<SparesSection spareMin={1} whoSees={NOBODY} kept={[]} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: C.more })));
    expect(m.setMin).toHaveBeenCalledWith(2);
    expect(screen.getByRole("group", { name: C.stepperLabel }).textContent).toContain("2");
  });

  it("stops at 1 and at 9", () => {
    const { rerender } = render(<SparesSection spareMin={1} whoSees={NOBODY} kept={[]} />);
    expect((screen.getByRole("button", { name: C.fewer }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<SparesSection spareMin={9} whoSees={NOBODY} kept={[]} />);
    expect((screen.getByRole("button", { name: C.more }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("puts a failed value back and says so in the toast", async () => {
    m.setMin.mockResolvedValue({ ok: false, reason: "invalid" });
    render(<SparesSection spareMin={2} whoSees={NOBODY} kept={[]} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: C.more })));
    expect(screen.getByRole("group", { name: C.stepperLabel }).textContent).toContain("2");
    expect(screen.getByRole("alert").textContent).toContain(C.failed);
  });

  // One save at a time: while a save is in flight both buttons wait, and the value shows the pending choice.
  const deferred = () => {
    const settle: { ok: (v: unknown) => void; no: (e: unknown) => void } = { ok: () => {}, no: () => {} };
    m.setMin.mockImplementation(() => new Promise((ok, no) => Object.assign(settle, { ok, no })));
    return settle;
  };
  const value = () => screen.getByRole("group", { name: C.stepperLabel }).textContent;
  const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

  it("holds both buttons while a save is pending, and frees them when it answers", async () => {
    const settle = deferred();
    render(<SparesSection spareMin={2} whoSees={NOBODY} kept={[]} />);
    await act(async () => fireEvent.click(button(C.more)));
    expect(value()).toContain("3");
    expect(button(C.more).getAttribute("aria-disabled")).toBe("true");
    expect(button(C.fewer).getAttribute("aria-disabled")).toBe("true");
    await act(async () => fireEvent.click(button(C.more)));
    expect(m.setMin.mock.calls).toEqual([[3]]);
    await act(async () => settle.ok({ ok: true }));
    expect(button(C.more).getAttribute("aria-disabled")).toBeNull();
    expect(value()).toContain("3");
  });

  it("rolls a refused or thrown save back to the last stored value", async () => {
    for (const answer of [(s: ReturnType<typeof deferred>) => s.ok({ ok: false, reason: "invalid" }), (s: ReturnType<typeof deferred>) => s.no(new Error("network"))]) {
      m.setMin.mockReset();
      m.setMin.mockResolvedValueOnce({ ok: true });
      render(<SparesSection spareMin={2} whoSees={NOBODY} kept={[]} />);
      await act(async () => fireEvent.click(button(C.more)));
      const settle = deferred();
      await act(async () => fireEvent.click(button(C.more)));
      expect(value()).toContain("4");
      await act(async () => answer(settle));
      expect(value()).toContain("3");
      expect(screen.getByRole("alert").textContent).toContain(C.failed);
      cleanup();
    }
  });

  it("shows the server's value when a redraw lands during or after the save", async () => {
    const settle = deferred();
    const { rerender } = render(<SparesSection spareMin={2} whoSees={NOBODY} kept={[]} />);
    await act(async () => fireEvent.click(button(C.more)));
    rerender(<SparesSection spareMin={5} whoSees={NOBODY} kept={[]} />);
    expect(value()).toContain("5");
    await act(async () => settle.ok({ ok: true }));
    rerender(<SparesSection spareMin={3} whoSees={NOBODY} kept={[]} />);
    expect(value()).toContain("3");
  });
});

describe("who sees them", () => {
  const friend = (name: string, over: Partial<WhoSeesFriend> = {}): WhoSeesFriend => ({
    publicId: `pub-${name.toLowerCase()}`, displayName: named(name), commander: null, direct: false, pods: [], ...over,
  });
  const who = (over: Partial<WhoSees> = {}): WhoSees => ({ asks: [], direct: [], throughPods: [], pods: [], ...over });

  it("lists each friend who sees them under how, every row a link to their page, never a switch", () => {
    const thursday = named("Thursday pod");
    render(
      <SparesSection
        spareMin={1}
        whoSees={who({
          asks: [{ ...friend("Ada"), days: 2 }],
          direct: [friend("Ben", { direct: true, pods: [thursday] })],
          throughPods: [friend("Cy", { pods: [thursday] })],
          pods: [thursday],
        })}
        kept={[]}
      />,
    );
    expect(document.querySelector("[data-who-sees-count]")?.textContent).toBe("2 friends see your spares: 1 directly, 1 through Thursday pod.");
    const rows = [...document.querySelectorAll("[data-who-sees-row]")];
    expect(rows.map((r) => r.getAttribute("data-who-sees-row"))).toEqual(["ask", "direct", "pods"]);
    expect(rows.map((r) => r.getAttribute("href"))).toEqual(["/friends/pub-ada", "/friends/pub-ben", "/friends/pub-cy"]);
    expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual([
      "Ada, Asked to see them · 2 days ago",
      "Ben, Directly · Thursday pod",
      "Cy, Thursday pod",
    ]);
    expect(rows.every((r) => r.className.includes("ph-no-capture"))).toBe(true);
    expect([...document.querySelectorAll("[data-who-sees-band]")].map((b) => b.textContent)).toEqual([W.bandDirect(1), W.bandPods(1)]);
    expect(screen.getByRole("link", { name: W.friendsAria }).getAttribute("href")).toBe("/friends");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("collapses past nine rows to eight, and Show all opens the rest", () => {
    const many = Array.from({ length: 12 }, (_, i) => friend(`F${String(i).padStart(2, "0")}`, { direct: true }));
    render(<SparesSection spareMin={1} whoSees={who({ direct: many })} kept={[]} />);
    expect(document.querySelectorAll("[data-who-sees-row]")).toHaveLength(8);
    const more = screen.getByRole("button", { name: /Show all 12/ });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(more);
    expect(document.querySelectorAll("[data-who-sees-row]")).toHaveLength(12);
    expect(screen.getByRole("button", { name: /Show fewer/ }).getAttribute("aria-expanded")).toBe("true");
  });

  it("draws nine rows whole, with no foot", () => {
    const nine = Array.from({ length: 9 }, (_, i) => friend(`F${i}`, { direct: true }));
    render(<SparesSection spareMin={1} whoSees={who({ direct: nine })} kept={[]} />);
    expect(document.querySelectorAll("[data-who-sees-row]")).toHaveLength(9);
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
  });

  it("says when nobody sees them, with no count line", () => {
    render(<SparesSection spareMin={1} whoSees={who()} kept={[]} />);
    expect(document.querySelector("[data-who-sees-none]")?.textContent).toContain(W.noneTitle);
    expect(document.querySelector("[data-who-sees-count]")).toBeNull();
    expect(screen.getByRole("link", { name: W.friendsAria }).getAttribute("href")).toBe("/friends");
  });
});

describe("kept back", () => {
  it("draws a kept card as the collection row, counted in the head", () => {
    render(<SparesSection spareMin={1} whoSees={NOBODY} kept={[card()]} />);
    expect(screen.getByRole("heading", { name: bandName(C.keptHead(1)) })).toBeTruthy();
    expect(screen.getByText("Sol Ring")).toBeTruthy();
    expect(screen.getByText("×3")).toBeTruthy();
  });

  it("draws the collection's mark key only when a kept row carries a mark (11.2)", () => {
    const { unmount } = render(<SparesSection spareMin={1} whoSees={NOBODY} kept={[card({ facts: ["gameChanger"] })]} />);
    expect(screen.getByRole("group", { name: cardMarkCopy.keyRegionAria })).toBeTruthy();
    // The key decodes a mark the row actually draws.
    expect(screen.getAllByTestId("card-fact-gameChanger").length).toBeGreaterThan(0);
    unmount();
    const plain = render(<SparesSection spareMin={1} whoSees={NOBODY} kept={[card()]} />);
    expect(screen.queryByRole("group", { name: cardMarkCopy.keyRegionAria })).toBeNull();
    plain.unmount();
    render(<SparesSection spareMin={1} whoSees={NOBODY} kept={[]} />);
    expect(screen.queryByRole("group", { name: cardMarkCopy.keyRegionAria })).toBeNull();
  });

  it("speaks the facts the shared cells draw silently: cost, rarity and bracket marks", () => {
    render(<SparesSection spareMin={1} whoSees={NOBODY} kept={[card({ facts: ["gameChanger"] })]} />);
    const x = screen.getByRole("button", { name: C.releaseAria("Sol Ring") });
    const said = x.getAttribute("aria-describedby") && document.getElementById(x.getAttribute("aria-describedby")!)?.textContent;
    expect(said).toBe(collectionRowSpoken(card({ facts: ["gameChanger"] })));
    expect(said).toMatch(/uncommon/);
    expect(said).toContain(spokenManaCost("{1}"));
    expect(said).toMatch(/game changer/i);
  });

  it("releases a card at once, and brings it back when the write fails", async () => {
    let answer: (v: unknown) => void = () => {};
    m.release.mockReturnValue(new Promise((r) => { answer = r; }));
    render(<SparesSection spareMin={1} whoSees={NOBODY} kept={[card()]} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: C.releaseAria("Sol Ring") })));
    expect(m.release).toHaveBeenCalledWith(SOL);
    expect(screen.queryByText("Sol Ring")).toBeNull();
    await act(async () => answer({ ok: false, reason: "invalid" }));
    expect(screen.getByText("Sol Ring")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain(C.failed);
  });

  it("re-asks an open search when a release lands, so the card let go appears", async () => {
    vi.useFakeTimers();
    try {
      m.search.mockResolvedValueOnce({ ok: true, hits: [] });
      m.release.mockResolvedValue({ ok: true });
      const { rerender } = render(<SparesSection spareMin={1} whoSees={NOBODY} kept={[card()]} />);
      fireEvent.change(screen.getByRole("searchbox", { name: C.searchLabel }), { target: { value: "sol" } });
      await act(async () => { await vi.advanceTimersByTimeAsync(200); });
      expect(screen.getByText(C.noMatch)).toBeTruthy();
      await act(async () => fireEvent.click(screen.getByRole("button", { name: C.releaseAria("Sol Ring") })));
      m.search.mockResolvedValueOnce({ ok: true, hits: [{ oracleId: SOL, name: "Sol Ring", spare: 2 }] });
      rerender(<SparesSection spareMin={1} whoSees={NOBODY} kept={[]} />);
      await act(async () => { await vi.advanceTimersByTimeAsync(200); });
      expect(m.search).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("button", { name: C.keepAria("Sol Ring", 2) })).toBeTruthy();
      expect((screen.getByRole("searchbox", { name: C.searchLabel }) as HTMLInputElement).value).toBe("sol");
    } finally {
      vi.useRealTimers();
    }
  });

  it("searches the reader's spares and keeps the card pressed", async () => {
    vi.useFakeTimers();
    try {
      m.search.mockResolvedValue({ ok: true, hits: [{ oracleId: SOL, name: "Sol Ring", spare: 2 }] });
      m.keep.mockResolvedValue({ ok: true });
      render(<SparesSection spareMin={1} whoSees={NOBODY} kept={[]} />);
      fireEvent.change(screen.getByRole("searchbox", { name: C.searchLabel }), { target: { value: "sol" } });
      await act(async () => { await vi.advanceTimersByTimeAsync(200); });
      expect(m.search).toHaveBeenCalledWith("sol");
      await act(async () => fireEvent.click(screen.getByRole("button", { name: C.keepAria("Sol Ring", 2) })));
      expect(m.keep).toHaveBeenCalledWith(SOL);
      expect((screen.getByRole("searchbox", { name: C.searchLabel }) as HTMLInputElement).value).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });
});
