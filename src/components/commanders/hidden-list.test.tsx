// The Hidden tab's list (hide-commander README §3, the Hidden board's states 4, 5, 6 and 12).
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HiddenRow } from "../../lib/commanders/hidden-row";
import { hiddenListCopy } from "../../lib/copy/commanders-hidden";
import { hideCommanderCopy } from "../../lib/copy/commander-explained";

// The actions are the boundary: the real ones reach the database through `lib/commanders/hidden`.
const hideCommanderAction = vi.fn<(oracleId: string, restore?: string) => Promise<boolean>>();
const unhideCommanderAction = vi.fn<(oracleId: string) => Promise<boolean>>();
// The original `hidden_at` each unhide is answered with (null: there was no row to remove), by row.
const restoreFor = vi.hoisted(() => ({ hiddenAt: (id: string): string | null => `at-${id}` }));
vi.mock("../../app/commanders/actions", () => ({
  hideCommanderAction: (...a: [string, string?]) => hideCommanderAction(...a),
  unhideCommanderForUndoAction: async (id: string) =>
    (await unhideCommanderAction(id)) ? { ok: true, hiddenAt: restoreFor.hiddenAt(id) } : { ok: false, hiddenAt: null },
}));

const { HiddenList, mergeServed } = await import("./hidden-list");

const row = (over: Partial<HiddenRow> & Pick<HiddenRow, "oracleId" | "name">): HiddenRow => ({
  colorIdentity: ["G"],
  imageUri: null,
  hiddenAt: "2026-10-31T15:00:00.000Z",
  lane: "foryou",
  built: false,
  href: `/commanders/${over.oracleId}`,
  ...over,
});

const GHALTA = row({ oracleId: "g", name: "Fixture Commander", href: "/commanders/ghalta-primal-hunger" });
const ASHLING = row({ oracleId: "a", name: "Ashling the Pilgrim", hiddenAt: "2026-10-29T12:00:00.000Z", lane: "discover" });
const ZADA = row({ oracleId: "z", name: "Zada, Hedron Grinder", hiddenAt: "2026-10-29T09:00:00.000Z", lane: null, built: true, href: "/decks/deck-1" });

const unhideButton = (name: string) => screen.getByRole("button", { name: `Unhide ${name}` });
const undoButton = (name: string) => screen.queryByRole("button", { name: `Undo unhiding ${name}` });

let stale = 0;
const onStale = () => {
  stale += 1;
};

beforeEach(() => {
  stale = 0;
  window.addEventListener("the99:commander-counts-stale", onStale);
  hideCommanderAction.mockReset().mockResolvedValue(true);
  unhideCommanderAction.mockReset().mockResolvedValue(true);
  restoreFor.hiddenAt = (id) => `at-${id}`;
});
afterEach(() => {
  window.removeEventListener("the99:commander-counts-stale", onStale);
  vi.useRealTimers();
  cleanup();
});

// The Undo row's label, drawn as the name and its destination kept whole on one line.
const undoLabel = (text: string) =>
  screen.getByText((_, el) => el?.hasAttribute("data-undo-label") === true && el.textContent === text);

const order = () => screen.getAllByRole("listitem").map((li) => li.getAttribute("data-hidden-row"));

describe("the Hidden list", () => {
  it("draws the rows in the order served (newest first), each dated without its year", () => {
    render(<HiddenList rows={[GHALTA, ASHLING, ZADA]} />);
    const items = screen.getAllByRole("listitem");
    expect(items.map((li) => li.getAttribute("data-hidden-row"))).toEqual(["g", "a", "z"]);
    expect(within(items[0]).getByText("Hidden Oct 31")).toBeInTheDocument();
    expect(within(items[1]).getByText("Hidden Oct 29")).toBeInTheDocument();
    expect(screen.queryByText(/2026/)).toBeNull();
    expect(screen.getByTestId("hidden-count")).toHaveTextContent("3 hidden · newest first");
  });

  it("opens the commander's page from the row, and a built commander's deck instead", () => {
    render(<HiddenList rows={[GHALTA, ZADA]} />);
    expect(screen.getByRole("link", { name: "Fixture Commander" })).toHaveAttribute(
      "href",
      "/commanders/ghalta-primal-hunger",
    );
    // READINESS Y3: a built commander's page 404s, so its row opens the deck and says so.
    expect(screen.getByRole("link", { name: "Open your Zada, Hedron Grinder deck" })).toHaveAttribute("href", "/decks/deck-1");
  });

  it("draws a row neither page resolves for without a link", () => {
    render(<HiddenList rows={[row({ oracleId: "n", name: "Nobody", href: null, lane: null })]} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Nobody")).toBeInTheDocument();
  });

  it("draws the shared zero state, with the glyph's words, when nothing is hidden", () => {
    render(<HiddenList rows={[]} />);
    expect(screen.getByRole("heading", { name: hiddenListCopy.empty.heading })).toBeInTheDocument();
    expect(document.body.textContent).toContain(
      "Press Hide on any commanders you don’t want suggested across For you, Discover, and Help me choose. You can bring them back into rotation from this page.",
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByTestId("hidden-count")).toBeNull();
  });

  it("hides only the empty state's glyph from a screen reader, never the word that reads it", () => {
    render(<HiddenList rows={[]} />);
    const word = screen.getByText("Hide");
    expect(word).toHaveClass("sr-only");
    expect(word.closest("[aria-hidden]")).toBeNull();
    const glyph = word.parentElement?.querySelector("svg");
    expect(glyph).toHaveAttribute("aria-hidden", "true");
  });

  describe("Unhide", () => {
    it("turns the row into the Undo row, saying where it went, and refreshes the counts", async () => {
      render(<HiddenList rows={[GHALTA, ASHLING, ZADA]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Fixture Commander"));
      });
      expect(unhideCommanderAction).toHaveBeenCalledWith("g");
      expect(undoLabel("Fixture Commander back in For you")).toBeInTheDocument();
      expect(undoButton("Fixture Commander")).toHaveFocus();
      expect(screen.getByTestId("hidden-count")).toHaveTextContent("2 hidden · newest first");
      expect(stale).toBe(1);
    });

    // A long name at 390 cut *back in For you* off with an ellipsis: the label wraps instead, and keeps where the
    // commander went whole on one line.
    it("wraps a long name rather than cutting off where it went", async () => {
      const PRESTON = row({ oracleId: "p", name: "Preston Garvey, Minuteman" });
      render(<HiddenList rows={[PRESTON]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Preston Garvey, Minuteman"));
      });
      const label = undoLabel("Preston Garvey, Minuteman back in For you");
      expect(label).not.toHaveClass("whitespace-nowrap");
      expect(label).not.toHaveClass("text-ellipsis");
      expect(within(label).getByText("back in For you")).toHaveClass("whitespace-nowrap");
    });

    it("names the lane by the commander's: Discover for one not owned, a neutral line for neither list", async () => {
      render(<HiddenList rows={[GHALTA, ASHLING, ZADA]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Ashling the Pilgrim"));
      });
      expect(undoLabel("Ashling the Pilgrim back in Discover")).toBeInTheDocument();
      await act(async () => {
        fireEvent.click(unhideButton("Zada, Hedron Grinder"));
      });
      // READINESS Y3: built, so in neither list.
      expect(undoLabel("Zada, Hedron Grinder unhidden")).toBeInTheDocument();
    });

    it("keeps the row when the unhide is refused, with the line under it and Try again (W3)", async () => {
      unhideCommanderAction.mockResolvedValue(false);
      render(<HiddenList rows={[GHALTA]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Fixture Commander"));
      });
      expect(undoButton("Fixture Commander")).toBeNull();
      expect(unhideButton("Fixture Commander")).toHaveFocus();
      const line = screen.getByRole("alert");
      expect(line).toHaveTextContent("We couldn’t unhide Fixture Commander.");
      expect(stale).toBe(0);

      unhideCommanderAction.mockResolvedValue(true);
      await act(async () => {
        fireEvent.click(within(line.closest("[data-refusal-line]") as HTMLElement).getByRole("button", { name: hideCommanderCopy.retry }));
      });
      expect(unhideCommanderAction).toHaveBeenCalledTimes(2);
      expect(undoLabel("Fixture Commander back in For you")).toBeInTheDocument();
    });

    // The line belongs to the row it names: pressing Unhide on another row leaves it, and its Try again, standing.
    it("keeps another row's refusal line when a different row is unhidden", async () => {
      unhideCommanderAction.mockResolvedValueOnce(false);
      render(<HiddenList rows={[GHALTA, ASHLING]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Fixture Commander"));
      });
      expect(screen.getByRole("alert")).toHaveTextContent("We couldn’t unhide Fixture Commander.");
      await act(async () => {
        fireEvent.click(unhideButton("Ashling the Pilgrim"));
      });
      expect(screen.getByRole("alert")).toHaveTextContent("We couldn’t unhide Fixture Commander.");
    });

    // The counts moved when the write landed, whichever press is now the newest.
    it("refreshes the counts for a write that landed after a later press superseded it", async () => {
      let land: (ok: boolean) => void = () => {};
      unhideCommanderAction.mockImplementationOnce(() => new Promise<boolean>((r) => (land = r)));
      hideCommanderAction.mockImplementationOnce(() => new Promise<boolean>(() => {}));
      render(<HiddenList rows={[GHALTA]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Fixture Commander"));
      });
      await act(async () => {
        fireEvent.click(undoButton("Fixture Commander")!);
      });
      await act(async () => {
        land(true);
      });
      expect(stale).toBe(1);
    });

    it("reads a thrown unhide as a refusal", async () => {
      unhideCommanderAction.mockRejectedValue(new Error("down"));
      render(<HiddenList rows={[GHALTA]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Fixture Commander"));
      });
      expect(screen.getByRole("alert")).toHaveTextContent("We couldn’t unhide Fixture Commander.");
    });
  });

  describe("Undo of an unhide", () => {
    it("hides it again: the row returns, and the counts refresh", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-10-31T15:00:00Z"));
      render(<HiddenList rows={[GHALTA]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Fixture Commander"));
      });
      await act(async () => {
        fireEvent.click(undoButton("Fixture Commander")!);
      });
      expect(hideCommanderAction).toHaveBeenCalledWith("g", "at-g");
      expect(unhideButton("Fixture Commander")).toHaveFocus();
      expect(screen.getByText("Hidden Oct 31")).toBeInTheDocument();
      expect(stale).toBe(2);
    });

    // Ruling R1: Undo puts it back exactly as it was. The server restores the original `hidden_at` the unhide answered.
    it("puts the re-hidden row back in its own place with its own date", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-01T12:00:00Z"));
      render(<HiddenList rows={[GHALTA, ASHLING, ZADA]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Ashling the Pilgrim"));
      });
      await act(async () => {
        fireEvent.click(undoButton("Ashling the Pilgrim")!);
      });
      expect(hideCommanderAction).toHaveBeenCalledWith("a", "at-a");
      expect(order()).toEqual(["g", "a", "z"]);
      expect(within(screen.getAllByRole("listitem")[1]).getByText("Hidden Oct 29")).toBeInTheDocument();
      expect(unhideButton("Ashling the Pilgrim")).toHaveFocus();
    });

    // No time (the unhide removed no row): the row's own date is handed back, so it keeps its place and its date.
    it("restores the row's own date in its own place when the unhide carried no time", async () => {
      restoreFor.hiddenAt = () => null;
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-01T12:00:00Z"));
      render(<HiddenList rows={[GHALTA, ASHLING, ZADA]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Ashling the Pilgrim"));
      });
      await act(async () => {
        fireEvent.click(undoButton("Ashling the Pilgrim")!);
      });
      expect(hideCommanderAction).toHaveBeenCalledWith("a", ASHLING.hiddenAt);
      expect(order()).toEqual(["g", "a", "z"]);
      expect(within(screen.getAllByRole("listitem")[1]).getByText("Hidden Oct 29")).toBeInTheDocument();
      expect(unhideButton("Ashling the Pilgrim")).toHaveFocus();
    });

    // Undo pressed while the unhide was in flight, and then the unhide was refused (or threw): the server row was
    // never removed, so the row stays at its ORIGINAL place and date, never moved to the top.
    it.each([
      ["refused", (land: { ok: (v: boolean) => void; fail: (e: Error) => void }) => land.ok(false)],
      ["threw", (land: { ok: (v: boolean) => void; fail: (e: Error) => void }) => land.fail(new Error("down"))],
    ])("keeps the row in its own place and date when the unhide it undoes %s", async (_, settle) => {
      const land = { ok: (_v: boolean) => {}, fail: (_e: Error) => {} };
      unhideCommanderAction.mockImplementationOnce(
        () => new Promise<boolean>((resolve, reject) => ((land.ok = resolve), (land.fail = reject))),
      );
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-11-01T12:00:00Z"));
      render(<HiddenList rows={[GHALTA, ASHLING, ZADA]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Ashling the Pilgrim"));
      });
      await act(async () => {
        fireEvent.click(undoButton("Ashling the Pilgrim")!);
      });
      await act(async () => {
        settle(land);
      });
      expect(hideCommanderAction).toHaveBeenCalledWith("a", ASHLING.hiddenAt);
      expect(order()).toEqual(["g", "a", "z"]);
      expect(within(screen.getAllByRole("listitem")[1]).getByText("Hidden Oct 29")).toBeInTheDocument();
      expect(unhideButton("Ashling the Pilgrim")).toHaveFocus();
      expect(screen.queryByRole("alert")).toBeNull();
    });

    // The row goes back at the PRESS, not once the unhide answers: its date is already on it.
    it("puts the row back in its own place at the press, before the unhide answers", async () => {
      unhideCommanderAction.mockImplementationOnce(() => new Promise<boolean>(() => {}));
      render(<HiddenList rows={[GHALTA, ASHLING, ZADA]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Ashling the Pilgrim"));
      });
      await act(async () => {
        fireEvent.click(undoButton("Ashling the Pilgrim")!);
      });
      expect(hideCommanderAction).not.toHaveBeenCalled();
      expect(order()).toEqual(["g", "a", "z"]);
      expect(within(screen.getAllByRole("listitem")[1]).getByText("Hidden Oct 29")).toBeInTheDocument();
      expect(unhideButton("Ashling the Pilgrim")).toHaveFocus();
    });

    it("says under the row where to hide it from when the hide is refused", async () => {
      hideCommanderAction.mockResolvedValue(false);
      render(<HiddenList rows={[GHALTA]} />);
      await act(async () => {
        fireEvent.click(unhideButton("Fixture Commander"));
      });
      await act(async () => {
        fireEvent.click(undoButton("Fixture Commander")!);
      });
      expect(undoLabel("Fixture Commander back in For you")).toBeInTheDocument();
      expect(undoButton("Fixture Commander")).toBeNull();
      expect(screen.getByRole("alert")).toHaveTextContent(hiddenListCopy.undoRow.refused("foryou"));
      expect(stale).toBe(1);
    });
  });

  // The unhide's action drops the list cache, and the route's next payload no longer carries the row; the Undo
  // row stands regardless, until the reader leaves the tab.
  it("keeps its Undo rows when the route hands it a new list", async () => {
    const { rerender } = render(<HiddenList rows={[GHALTA, ASHLING]} />);
    await act(async () => {
      fireEvent.click(unhideButton("Fixture Commander"));
    });
    rerender(<HiddenList rows={[ASHLING]} />);
    expect(undoButton("Fixture Commander")).toBeInTheDocument();
    expect(order()).toEqual(["g", "a"]);
  });

  // A soft navigation back, or a back/forward restore, hands a newer list: its rows are taken, not the first one's.
  it("takes a new list's rows from the route, where it has pressed nothing", () => {
    const { rerender } = render(<HiddenList rows={[ASHLING]} />);
    rerender(<HiddenList rows={[GHALTA, ASHLING, ZADA]} />);
    expect(order()).toEqual(["g", "a", "z"]);
    expect(screen.getByTestId("hidden-count")).toHaveTextContent("3 hidden · newest first");
    rerender(<HiddenList rows={[ZADA]} />);
    expect(order()).toEqual(["z"]);
  });
});

describe("mergeServed", () => {
  it("keeps a pressed row the new list lacks, in the server's order, and nothing unpressed", () => {
    const pressed = new Map([["g", "back" as const]]);
    expect(mergeServed([ASHLING, ZADA], [GHALTA, ASHLING, ZADA], pressed).map((r) => r.oracleId)).toEqual(["g", "a", "z"]);
    expect(mergeServed([ZADA], [GHALTA, ASHLING, ZADA], pressed).map((r) => r.oracleId)).toEqual(["g", "z"]);
  });

  it("takes the new list's copy of a row it carries", () => {
    const moved = { ...ASHLING, hiddenAt: "2026-11-01T00:00:00.000Z" };
    const merged = mergeServed([moved, GHALTA], [GHALTA, ASHLING], new Map([["a", "hidden" as const]]));
    expect(merged).toEqual([moved, GHALTA]);
  });
});
