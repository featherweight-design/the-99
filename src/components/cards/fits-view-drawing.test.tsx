import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { maybeCopy } from "../../lib/copy/maybe";
import { swapToolsCopy } from "../../lib/copy/swap-tools";
import type { FitsRead } from "../../lib/swaps/fits";
import type { FitsReadPanel } from "../../lib/swaps/fits-read-run";
import type { StoredFitsRead } from "../../lib/swaps/fits-read-state";
import { FitsViewDrawing, fitsCandidateKey, fitsCandidates, type FitsViewDrawingProps } from "./fits-view-drawing";

// The drawing half draws from props alone: no server action is mocked here because none is imported.
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
  useLinkStatus: () => ({ pending: false }),
}));

// The preview itself is `hover-preview.test.tsx`'s.
vi.mock("../ui/preview-button", () => ({
  PreviewButton: ({ imageUri, ...props }: { imageUri: string | null } & React.ButtonHTMLAttributes<HTMLButtonElement>) =>
    <button data-preview={imageUri ?? ""} {...props} />,
}));

const copy = swapToolsCopy.fits;
const r = copy.read;

const fitsRead = (over: Partial<FitsRead> = {}): FitsRead => ({
  card: { oracleId: "o-ajani", name: "Ajani Unrelenting", colorIdentity: ["W"], commanderLegal: true, role: "other" },
  staple: false, owned: 1, free: 1,
  fits: [
    { id: "d-gob", name: "Goblins", commanders: ["Krenko, Mob Boss"], need: null, reason: null },
    { id: "d-kra", name: "Kratos", commanders: ["Kratos, God of War"], need: null, reason: null },
  ],
  holds: [{ id: "d-held", name: "Angels", commanders: ["Aurelia"], quantity: 1 }],
  excluded: [],
  ...over,
});
const stored = (over: Partial<StoredFitsRead> = {}): StoredFitsRead => ({
  readId: "r1", outcome: "picks", refunded: false, at: "2026-10-12T20:00:00Z", candidates: 2,
  changed: [], setChanged: false, resolved: [], current: true, cut: { deckId: "d-gob", state: "found", oracleId: "o-cut", reason: "" },
  picks: [{
    deckId: "d-gob", planSource: "v2", cut: null,
    parts: [{ card: "o-ajani" }, { text: " makes a body for " }, { card: "o-krenko" }, { text: " to double." }],
    cites: [],
  }],
  ...over,
});
const allowance = { used: 1, limit: 5, nextAt: null, reopensAt: null } as unknown as FitsReadPanel["allowance"];
const panelOf = (view: Partial<FitsReadPanel["view"]> = {}): FitsReadPanel => ({
  fits: fitsRead(), candidates: 2, planSources: { "d-gob": "v2", "d-kra": "none" },
  names: { "o-ajani": "Ajani Unrelenting", "o-krenko": "Krenko, Mob Boss", "o-cut": "Goblin Instigator" },
  images: {}, commanderIds: { "d-gob": ["o-krenko"] },
  allowance, view: { pending: null, stored: null, failed: null, ...view },
});

const fns = () => ({
  onBack: vi.fn(), onOpenCard: vi.fn(), onPress: vi.fn(), onToggleFold: vi.fn(), onRetryList: vi.fn(),
  onSwap: vi.fn(), onFindCut: vi.fn(), onAddRead: vi.fn(), onAddFree: vi.fn(),
});
const props = (over: Partial<FitsViewDrawingProps> = {}): FitsViewDrawingProps => {
  const read = fitsRead();
  return {
    card: { oracleId: "o-ajani", colorIdentity: ["W"] }, name: "Ajani Unrelenting", owned: 1, freeNow: 1, countsKnown: true,
    panel: panelOf(),
    list: { read, shown: read.fits, holds: read.holds, role: "other", loadState: "ready", busy: null, refused: null, noteFor: () => null },
    running: null, now: 0, runCount: null, pressFailed: false, tooBigFor: null, fresh: null, foldOpen: false,
    busy: false, writing: false, refused: null, actFor: () => null, announced: "", bodyReady: true, restored: false, leaving: false,
    headingRef: createRef<HTMLHeadingElement>(),
    ...fns(), ...over,
  };
};

afterEach(cleanup);

describe("FitsViewDrawing (props only)", () => {
  it("draws the header, the offer and the free list, and each press calls its prop", () => {
    const p = props();
    render(<FitsViewDrawing {...p} />);
    expect(screen.getByRole("heading", { name: copy.pickerTitle })).toBeInTheDocument();
    expect(screen.getByTestId("fits-copies")).toHaveTextContent(copy.copies(1, 1));
    expect(screen.getByTestId("read-band-offer")).toHaveTextContent(r.offerLead(2, "Ajani Unrelenting"));
    expect(screen.getAllByTestId("fits-row")).toHaveLength(2);
    expect(screen.getByTestId("fits-holds-row")).toHaveTextContent("Angels");
    fireEvent.click(screen.getByRole("button", { name: r.backAria("Ajani Unrelenting") }));
    expect(p.onBack).toHaveBeenCalledTimes(1);
    fireEvent.click(within(screen.getByTestId("read-band-offer")).getByRole("button", { name: r.pressAria("Ajani Unrelenting") }));
    expect(p.onPress).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: copy.addUsesFreeAria("Ajani Unrelenting", "Kratos") }));
    expect(p.onAddFree).toHaveBeenCalledWith(expect.objectContaining({ id: "d-kra" }));
  });

  it("draws nothing under the header until the body is ready", () => {
    render(<FitsViewDrawing {...props({ bodyReady: false })} />);
    expect(screen.getByRole("heading", { name: copy.pickerTitle })).toBeInTheDocument();
    expect(screen.queryByTestId("read-band-offer")).toBeNull();
    expect(screen.queryAllByTestId("fits-row")).toHaveLength(0);
  });

  it("draws a stored read's row, folds the free list under it, and hands the row's presses their deck", () => {
    const p = props({ panel: panelOf({ stored: stored() }) });
    render(<FitsViewDrawing {...p} />);
    expect(screen.getByRole("region", { name: r.resultHead })).toBeInTheDocument();
    expect(screen.getByTestId("read-row-sentence")).toHaveTextContent("Ajani Unrelenting makes a body for Krenko, Mob Boss to double.");
    // The free list is folded behind its toggle once a read is drawn.
    expect(screen.queryAllByTestId("fits-row")).toHaveLength(0);
    fireEvent.click(screen.getByTestId("fits-fold"));
    expect(p.onToggleFold).toHaveBeenCalledTimes(1);
    const row = screen.getByTestId("read-row");
    fireEvent.click(within(row).getByRole("button", { name: r.swapInAria("Ajani Unrelenting", "Goblins", "Goblin Instigator") }));
    expect(p.onSwap).toHaveBeenCalledWith("d-gob", "o-cut", "Goblin Instigator");
  });

  it("draws the failed list with its retry, and the none-fit line when no deck can take the card", () => {
    const failed = props({ list: { ...props().list, read: null, shown: [], holds: [], loadState: "failed" }, panel: null });
    const { unmount } = render(<FitsViewDrawing {...failed} />);
    fireEvent.click(screen.getByRole("button", { name: swapToolsCopy.sheet.retry }));
    expect(failed.onRetryList).toHaveBeenCalledTimes(1);
    unmount();
    const none = fitsRead({ fits: [], holds: [] });
    render(<FitsViewDrawing {...props({ panel: panelOf(), list: { ...props().list, read: none, shown: [], holds: [] } })} />);
    expect(screen.getByText(copy.noneByColorsOne("Ajani Unrelenting", "white"))).toBeInTheDocument();
  });

  it("counts the decks a read would be for from the list as last read, falling back to the panel", () => {
    const panel = panelOf();
    expect(fitsCandidates(panel, null)).toBe(2);
    expect(fitsCandidates(panel, fitsRead({ fits: [] }))).toBe(0);
    expect(fitsCandidates(null, fitsRead())).toBe(0);
    expect(fitsCandidateKey(panel, null)).toBe("d-gob,d-kra");
  });
});

describe("FitsViewDrawing: Send to Maybeboard (Maybeboard addendum-fits)", () => {
  it("draws no Maybeboard press without onMaybe (the landing demo)", () => {
    render(<FitsViewDrawing {...props({ panel: panelOf({ stored: stored() }), foldOpen: true })} />);
    expect(screen.queryByRole("button", { name: maybeCopy.sendToDeckAria("Ajani Unrelenting", "Goblins") })).toBeNull();
  });

  it("M1: a read row's third press sends its deck, from the read", () => {
    const onMaybe = vi.fn();
    render(<FitsViewDrawing {...props({ panel: panelOf({ stored: stored() }), onMaybe })} />);
    const row = screen.getByTestId("read-row");
    const press = within(row).getByRole("button", { name: maybeCopy.sendToDeckAria("Ajani Unrelenting", "Goblins") });
    expect(press).toHaveTextContent(maybeCopy.send);
    expect(press).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(press);
    expect(onMaybe).toHaveBeenCalledWith("d-gob", "read");
  });

  it("M2: sent, the press lights and Swap in and Add only go unavailable, with no line under it", () => {
    const onMaybe = vi.fn();
    render(<FitsViewDrawing {...props({ panel: panelOf({ stored: stored() }), onMaybe, actFor: (id) => (id === "d-gob" ? { kind: "maybe" } : null) })} />);
    const row = screen.getByTestId("read-row");
    const lit = within(row).getByRole("button", { name: maybeCopy.onDeckBoardAria("Ajani Unrelenting", "Goblins") });
    expect(lit).toHaveTextContent(maybeCopy.onBoard);
    expect(lit).toHaveAttribute("aria-pressed", "true");
    expect(lit).not.toBeDisabled();
    expect(within(row).getByRole("button", { name: r.swapInAria("Ajani Unrelenting", "Goblins", "Goblin Instigator") })).toBeDisabled();
    expect(within(row).getByRole("button", { name: r.addOnlyAria("Ajani Unrelenting", "Goblins") })).toBeDisabled();
    fireEvent.click(lit);
    expect(onMaybe).toHaveBeenCalledWith("d-gob", "read");
  });

  it("M2: a row's Add only makes its Maybeboard press unavailable", () => {
    render(<FitsViewDrawing {...props({ panel: panelOf({ stored: stored() }), onMaybe: vi.fn(), actFor: () => ({ kind: "added", toBuy: false }) })} />);
    expect(within(screen.getByTestId("read-row")).getByRole("button", { name: maybeCopy.sendToDeckAria("Ajani Unrelenting", "Goblins") })).toBeDisabled();
  });

  it("M2: a refused move shows the action's words on its read row", () => {
    render(<FitsViewDrawing {...props({ panel: panelOf({ stored: stored() }), onMaybe: vi.fn(), refused: { deckId: "d-gob", kind: "maybe", message: maybeCopy.error.full } })} />);
    expect(screen.getByTestId("read-row")).toHaveTextContent(maybeCopy.error.full);
  });

  it("M3: each free-list row gets the Maybeboard square; sent, it lights and Add goes unavailable, with no note", () => {
    const onMaybe = vi.fn();
    render(<FitsViewDrawing {...props({ onMaybe, maybeFor: (id) => id === "d-kra", maybeRefused: { deckId: "d-gob", message: maybeCopy.error.fallback } })} />);
    const [gob, kra] = screen.getAllByTestId("fits-row");
    fireEvent.click(within(gob).getByRole("button", { name: maybeCopy.sendToDeckAria("Ajani Unrelenting", "Goblins") }));
    expect(onMaybe).toHaveBeenCalledWith("d-gob", "list");
    expect(gob).toHaveTextContent(maybeCopy.error.fallback);
    const lit = within(kra).getByRole("button", { name: maybeCopy.onDeckBoardAria("Ajani Unrelenting", "Kratos") });
    expect(lit).toHaveAttribute("aria-pressed", "true");
    expect(within(kra).getByRole("button", { name: copy.addUsesFreeAria("Ajani Unrelenting", "Kratos") })).toBeDisabled();
  });
});

describe("FitsViewDrawing: the included cut (addendum-one-cut)", () => {
  const at = (cut: StoredFitsRead["cut"], over: Partial<FitsViewDrawingProps> = {}) => {
    const p = props({ panel: panelOf({ stored: stored({ cut }) }), ...over });
    render(<FitsViewDrawing {...p} />);
    return { p, row: screen.getByTestId("read-row") };
  };
  const findName = r.findCutAria("Ajani Unrelenting", "Goblins");

  it("on offer, the press hands its deck, and a changed deck's is unavailable", () => {
    const { p, row } = at(null);
    fireEvent.click(within(row).getByRole("button", { name: findName }));
    expect(p.onFindCut).toHaveBeenCalledWith("d-gob");
    cleanup();
    render(<FitsViewDrawing {...props({ panel: panelOf({ stored: stored({ cut: null, current: false, changed: [{ deckId: "d-gob", reason: "deck" }] }) }) })} />);
    expect(screen.getByRole("button", { name: findName })).toBeDisabled();
  });

  it("found, both cards stand side by side and open on a press", () => {
    const { p, row } = at({ deckId: "d-gob", state: "found", oracleId: "o-cut", reason: "It only makes one body." });
    const swap = within(row).getByTestId("read-row-swap");
    fireEvent.click(within(swap).getByRole("button", { name: `${r.goesOut}: Goblin Instigator` }));
    expect(p.onOpenCard).toHaveBeenCalledWith("o-cut");
    fireEvent.click(within(swap).getByRole("button", { name: `${r.comesIn}: Ajani Unrelenting` }));
    expect(p.onOpenCard).toHaveBeenCalledWith("o-ajani");
  });

  it("used on another deck, leaves this one Add only and no cut", () => {
    const { row } = at({ deckId: "d-kra", state: "found", oracleId: "o-cut", reason: "" });
    expect(within(row).queryByTestId("read-row-swap")).toBeNull();
    expect(within(row).queryByRole("button", { name: findName })).toBeNull();
    expect(within(row).getByRole("button", { name: r.addOnlyAria("Ajani Unrelenting", "Goblins") })).toBeEnabled();
  });

  it("draws a strip of the decks' commanders over the offer, and each free row's own", () => {
    const read = fitsRead();
    const withArt = fitsRead({ fits: read.fits.map((d) => ({ ...d, art: `https://img/${d.id}.jpg` })) });
    render(<FitsViewDrawing {...props({ list: { ...props().list, read: withArt, shown: withArt.fits } })} />);
    expect(screen.getByTestId("read-band-offer").querySelectorAll("[data-deck-art] > span")).toHaveLength(2);
  });
});
