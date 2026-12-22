// A screen, step or list that opens is read from its top (docs/agents/open-at-top.md). jsdom has no layout, so what is
// pinned here is that each swap writes the scroll, and which swaps do: whether a reader sees the top was measured in Chromium.
import { fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UploadPreview } from "../../app/collection/actions";
import { guidedBuildCopy } from "../../lib/copy/guided-build";
import { trackerCopy } from "../../lib/copy/tracker";
import type { GuidedState } from "../../lib/guided/store";
import { replay, type Game } from "../../lib/tracker/engine";
import { stubViewport } from "../../test-utils/stub-viewport";
import { IssueInspector } from "../collection/issue-inspector";
import { DeckMenuSheet } from "../decks/deck-menu-sheet";
import { GuidedRunDialog, GuidedRunPage } from "../decks/guided/guided-run-view";
import { GuidedSheet } from "../decks/guided/guided-sheet";
import { SocialModal } from "../social/social-modal";
import { Sheet as TrackerSheet, type SheetView } from "../tracker/sheet";
import { startInView, startUnder, useWindowTop } from "./scroll-reset";

const scrollTo = vi.fn();
const atWindow = (y: number) => Object.defineProperty(window, "scrollY", { value: y, configurable: true, writable: true });
beforeEach(() => {
  scrollTo.mockReset().mockImplementation(() => atWindow(0));
  vi.stubGlobal("scrollTo", scrollTo);
});
afterEach(() => {
  atWindow(0);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Leaves a box part way down, as a reader does: the offset, then the event the browser sends for it. */
function scrollBox(el: HTMLElement, top: number) {
  el.scrollTop = top;
  fireEvent.scroll(el);
}

function Modal() {
  const [at, setAt] = useState<"list" | "pick" | "printings">("list");
  return (
    <SocialModal title={at} closeLabel="Close" onClose={() => {}} screen={at} onBack={at === "list" ? undefined : () => setAt("list")} backLabel="Back">
      <button type="button" onClick={() => setAt(at === "list" ? "pick" : "printings")}>on</button>
    </SocialModal>
  );
}
const modalBody = () => document.querySelector<HTMLElement>("[data-social-modal-body]")!;

describe("a sheet with screens", () => {
  it("opens a new screen at its top, and Back returns to where the last one was left", () => {
    render(<Modal />);
    scrollBox(modalBody(), 600);
    fireEvent.click(screen.getByRole("button", { name: "on" }));
    expect(modalBody().scrollTop).toBe(0);
    scrollBox(modalBody(), 200);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(modalBody().scrollTop).toBe(600);
  });

  it("opens a screen at its top again after Back went past it", () => {
    render(<Modal />);
    fireEvent.click(screen.getByRole("button", { name: "on" }));
    scrollBox(modalBody(), 200);
    fireEvent.click(screen.getByRole("button", { name: "on" }));
    expect(modalBody().scrollTop).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    scrollBox(modalBody(), 50);
    fireEvent.click(screen.getByRole("button", { name: "on" }));
    expect(modalBody().scrollTop).toBe(0);
  });

  it("does the same for a step of the deck's menu sheet", () => {
    function Menu() {
      const [mode, setMode] = useState("menu");
      const trigger = useRef<HTMLElement>(null);
      const back = () => setMode("menu");
      return (
        <DeckMenuSheet panelId="p" headId="h" deckName="Deck" commanderName={null} step={mode === "menu" ? null : { title: "A step", onBack: back }}
          busy={false} onClose={() => {}} onBackStep={() => false} returnFocusRef={trigger} mode={mode}>
          <button type="button" onClick={() => setMode(mode === "menu" ? "move" : "menu")}>swap</button>
        </DeckMenuSheet>
      );
    }
    render(<Menu />);
    const body = document.querySelector<HTMLElement>("[data-deck-menu-sheet]")!.parentElement!;
    scrollBox(body, 300);
    fireEvent.click(screen.getByRole("button", { name: "swap" }));
    expect(body.scrollTop).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "swap" }));
    expect(body.scrollTop).toBe(300);
  });
});

describe("steps in one scroll box", () => {
  it("opens each step of the guided build at its top", () => {
    const strategies = [{ key: "artifacts", label: "Artifacts", blurb: "Play many artifacts.", source: "edhrec", backing: [{ oracleId: "o1", name: "Etherium Sculptor" }] }] as never;
    render(<GuidedSheet onLeaveStrategy={() => {}} commanderName="Brago" deckName="Brago" strategies={strategies}
      carry={{ strategyKey: "artifacts", bracket: 3, poolMode: "cap", budgetCents: null, kept: [], direction: null, themes: [] }}
      extraKept={[]} keeps={[]} pending={false} onConfirm={() => {}} onClose={() => {}} direction="" read={{ at: "idle" }} />);
    const body = screen.getByRole("dialog").querySelector<HTMLElement>(".overflow-y-auto")!;
    for (const next of [guidedBuildCopy.sheet.next.bracket, guidedBuildCopy.sheet.next.cards]) {
      body.scrollTop = 400;
      fireEvent.click(screen.getByRole("button", { name: next }));
      expect(body.scrollTop).toBe(0);
    }
  });

  it("opens another tab of the life tracker's sheet at its top", () => {
    const game: Game = { config: { tableId: "t", startingLife: 40, seats: [{ seat: 0, commanders: 1 }, { seat: 1, commanders: 1 }], first: 0, layout: "phone-2" }, log: [] };
    const seat = (n: number) => ({ seat: n, you: n === 0, name: "Hugh", art: null, partnerArt: null, commander: "Sai", partner: null, deck: null });
    function Tracker() {
      const [view, setView] = useState<SheetView>({ seat: 0, tab: "counters" });
      return <TrackerSheet view={view} seats={[seat(0), seat(1)]} state={replay(game)} game={game} rot={0} onView={setView} onClose={() => {}} onCommit={() => {}} onUndo={() => {}} />;
    }
    render(<Tracker />);
    const panel = screen.getByRole("tabpanel");
    panel.scrollTop = 200;
    fireEvent.click(screen.getByRole("tab", { name: trackerCopy.sheet.tabs.table }));
    expect(panel.scrollTop).toBe(0);
  });

  it("gives the upload's two issue lists a scroll box each", () => {
    stubViewport(1280);
    const preview: UploadPreview = {
      uploadId: "u1", matchedCardCount: 10, skippedByDesignCount: 0, currentCollectionCount: 0, filename: "c.csv", rowCount: 400,
      unmatchedRows: [{ name: "Card", setCode: "abc", line: 2, quantity: 1 }], parseErrors: [{ line: 900, reason: "Bad row" }],
    };
    render(<IssueInspector preview={preview} initialTab="unmatched" onClose={() => {}} />);
    const list = () => screen.getByRole("tabpanel").querySelector("[data-issue-list]");
    const first = list();
    fireEvent.click(screen.getAllByRole("tab")[1]);
    expect(list()).not.toBe(first);
  });
});

describe("the guided build landing", () => {
  const run = (state: GuidedState["state"]): GuidedState => ({
    id: "r1", kind: "draft", draftApplied: null, readySeenAt: null, state, strategyKey: "landfall", strategyLabel: "Lands matter",
    createdAt: new Date(), pairs: [], buyTotalCents: null, bracketBefore: null, bracketAfter: null, bracketTarget: 3,
    poolMode: "cap", budgetCents: null, kept: [], direction: null, errorClass: null,
  });
  const g = (state: GuidedState["state"]) => ({ run: run(state), starting: false, refused: false, retry: () => {}, lost: false });

  it("shows the result from the page's top, and moves nothing while the wait runs on", () => {
    const page = (state: GuidedState["state"]) => <GuidedRunPage deckId="d1" deckName="Zimone" g={g(state)} onOpenDeck={() => {}} opening={false} />;
    atWindow(500);
    const { rerender } = render(page("running"));
    rerender(page("running"));
    expect(scrollTo).not.toHaveBeenCalled();
    rerender(page("done"));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it("shows the result from the window's top, and leaves the page under it alone", () => {
    const dialog = (state: GuidedState["state"]) => <GuidedRunDialog deckId="d1" deckName="Zimone" g={g(state)} onClose={() => {}} />;
    atWindow(500);
    const { rerender } = render(dialog("running"));
    const body = screen.getByRole("dialog").querySelector<HTMLElement>(".overflow-y-auto")!;
    body.scrollTop = 300;
    rerender(dialog("done"));
    expect(body.scrollTop).toBe(0);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe("useWindowTop", () => {
  const Page = ({ step, on }: { step: string; on?: boolean }) => { useWindowTop(step, on); return null; };

  it("moves on a new step only: never on mount, on the same step, or where the page is not its own", () => {
    atWindow(500);
    const { rerender } = render(<Page step="a" />);
    rerender(<Page step="a" />);
    rerender(<Page step="b" on={false} />);
    expect(scrollTo).not.toHaveBeenCalled();
    rerender(<Page step="c" />);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});

describe("a list under a pinned bar, and a card on a longer page", () => {
  const at = (top: number, bottom: number) => {
    const el = document.createElement("div");
    el.getBoundingClientRect = () => ({ top, bottom }) as DOMRect;
    el.scrollIntoView = vi.fn();
    return el;
  };

  it("brings the list's start under the bar only when it had gone beneath it", () => {
    const bar = at(0, 200);
    const under = at(-400, 900);
    startUnder(under, bar);
    expect(under.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    const below = at(210, 900);
    startUnder(below, bar);
    expect(below.scrollIntoView).not.toHaveBeenCalled();
  });

  it("brings a card's top back only when the window is past it", () => {
    const past = at(-300, 500);
    startInView(past);
    expect(past.scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    const seen = at(40, 500);
    startInView(seen);
    expect(seen.scrollIntoView).not.toHaveBeenCalled();
  });
});
