import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SetIndexView } from "./set-index-view";
import type { SetIndexRow } from "../../lib/sets/read";
import { setsIndexCopy } from "../../lib/copy/set-collections";

let search = "";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
}));

beforeEach(() => {
  search = "";
  // This page's own path: `mirrorUrl` makes no write naming another path, as a mirror never moves
  // the page.
  window.history.pushState(null, "", "/collection/sets");
});

const set = (over: Partial<SetIndexRow>): SetIndexRow => ({
  code: "eoe", name: "Edge of Eternities", releasedAt: "2026-08-01",
  iconSvgUri: "https://svgs.scryfall.io/sets/eoe.svg", setType: "expansion",
  parentSetCode: null,
  owned: 62, baseSetSize: 276, extrasOwned: 4, extrasTotal: 123, percent: 22, ...over,
});

const noSearch = () => Promise.resolve([]);

describe("SetIndexView — S1 first run", () => {
  it("points at upload when nothing has been uploaded", () => {
    render(<SetIndexView sets={[]} cardCount={0} onSearch={noSearch} />);
    expect(screen.getByText(setsIndexCopy.firstRun.heading)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: setsIndexCopy.firstRun.primary }))
      .toHaveAttribute("href", "/collection/replace");
  });

  // The page above draws "Your sets" as its h1 and the place head draws "Collection" as a
  // <p>, so every empty state here is one level down (collection surfaces E11).
  it("draws its empty titles as h2s, never a second h1", async () => {
    const { unmount } = render(<SetIndexView sets={[]} cardCount={0} onSearch={noSearch} />);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: setsIndexCopy.firstRun.heading })).toBeTruthy();
    unmount();
    const onSearch = vi.fn().mockResolvedValue([]);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzzz" } });
    await waitFor(() => expect(screen.getByText("No collectible set matches zzzz")).toBeInTheDocument());
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("offers the search the empty state promises", () => {
    // The copy says "or search a set to browse it at 0%". It previously said that with no
    // field on the page.
    render(<SetIndexView sets={[]} cardCount={0} onSearch={noSearch} />);
    expect(screen.getByText(/search a set to browse it at 0%/)).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toBeInTheDocument();
  });
});

describe("SetIndexView — S2 populated", () => {
  it("renders a row per held set with its ratio and percent", () => {
    render(<SetIndexView sets={[set({})]} cardCount={1200} onSearch={noSearch} />);
    expect(screen.getByText("62 / 276 · 22%")).toBeInTheDocument();
  });

  it("links each row to that set's grid", () => {
    render(<SetIndexView sets={[set({})]} cardCount={1200} onSearch={noSearch} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/collection/sets/eoe");
  });

  it("names the ratio for a screen reader rather than leaving it as two numbers", () => {
    render(<SetIndexView sets={[set({})]} cardCount={1200} onSearch={noSearch} />);
    expect(screen.getByRole("link", {
      // The extras clause is appended in addendum R2 §30: the label is explicit, so it
      // replaces every descendant and a visible figure absent from it reaches nobody.
      name: "Edge of Eternities: you have 62 of 276 in the checklist, and 4 of 123 extras",
    })).toBeInTheDocument();
  });

  it("says you have none rather than reading 0 of 276 aloud", () => {
    render(<SetIndexView sets={[set({ owned: 0, percent: 0 })]} cardCount={1} onSearch={noSearch} />);
    expect(screen.getByRole("link", {
      name: "Edge of Eternities: you have none of 276 in the checklist, and 4 of 123 extras",
    })).toBeInTheDocument();
  });

  it("states the collection total at rest", () => {
    render(<SetIndexView sets={[set({})]} cardCount={1200} onSearch={noSearch} />);
    expect(screen.getByText("1 set · 1,200 cards")).toBeInTheDocument();
  });
});

describe("SetIndexView — S5 not indexed", () => {
  it("tags a set with nothing classified instead of printing a percentage", () => {
    render(
      <SetIndexView
        sets={[set({
          baseSetSize: null, percent: null, owned: 0, extrasOwned: 0, extrasTotal: 0,
        })]}
        cardCount={4}
        onSearch={noSearch}
      />,
    );
    expect(screen.getByText(setsIndexCopy.notIndexed.tag)).toBeInTheDocument();
    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.queryByText(/0 \/ 0/)).toBeNull();
  });
});

describe("SetIndexView — a set with no base run", () => {
  // Edge of Eternities: Stellar Sights: no base run, so its row reads against every printing
  // of it (`sectionsOf`), the ratio and bar of any other set (Hugh, 2026-10-05).
  it("draws the ratio against every printing, never an owned-only count or the not-indexed tag", () => {
    render(
      <SetIndexView
        sets={[set({
          name: "Edge of Eternities: Stellar Sights", code: "eos",
          baseSetSize: 180, percent: 9, owned: 17, extrasOwned: 0, extrasTotal: 0,
        })]}
        cardCount={17}
        onSearch={noSearch}
      />,
    );
    expect(screen.queryByText("17 owned")).toBeNull();
    expect(screen.queryByText(setsIndexCopy.notIndexed.tag)).toBeNull();
    expect(screen.getByRole("link")).toHaveAccessibleName(/17 of 180/);
  });
});

describe("SetIndexView — search rows", () => {
  it("does not call an indexed set 'not indexed' just because search skipped its count", async () => {
    // searchSets deliberately returns no percentage — running placement over every match
    // would cost the whole catalogue — and that is a different fact from a catalog that
    // has not been indexed.
    const onSearch = vi.fn().mockResolvedValue([
      { ...set({ code: "bro", name: "The Brothers' War" }), percent: null, uncounted: true },
    ]);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "brothers" } });
    await waitFor(() => expect(screen.getByText("The Brothers' War")).toBeInTheDocument());
    expect(screen.queryByText(setsIndexCopy.notIndexed.tag)).toBeNull();
  });

  it("names the set in an unindexed row so two of them are not announced alike", () => {
    render(
      <SetIndexView
        sets={[set({ baseSetSize: null, percent: null, owned: 0 })]}
        cardCount={4}
        onSearch={noSearch}
      />,
    );
    expect(screen.getByRole("link", { name: /^Edge of Eternities:/ })).toBeInTheDocument();
  });

  it("ignores a stale response that lands after a newer query", async () => {
    let resolveFirst: (rows: SetIndexRow[]) => void = () => {};
    const onSearch = vi.fn()
      .mockImplementationOnce(() => new Promise((r) => { resolveFirst = r; }))
      .mockResolvedValueOnce([set({ code: "dsk", name: "Duskmourn" })]);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    const field = screen.getByRole("searchbox");
    // The first query has to be allowed past the debounce before the second is typed,
    // or it never starts and there is no stale response to ignore.
    fireEvent.change(field, { target: { value: "a" } });
    await waitFor(() => expect(onSearch).toHaveBeenCalledWith("a"));
    fireEvent.change(field, { target: { value: "dusk" } });
    await waitFor(() => expect(screen.getByText("Duskmourn")).toBeInTheDocument());
    resolveFirst([set({ code: "bro", name: "The Brothers' War" })]);
    await waitFor(() => expect(screen.getByText("Duskmourn")).toBeInTheDocument());
    expect(screen.queryByText("The Brothers' War")).toBeNull();
  });
});

describe("SetIndexView — S3 and S4 search", () => {
  it("reaches sets you hold nothing from", async () => {
    const onSearch = vi.fn().mockResolvedValue([
      set({ code: "bro", name: "The Brothers' War", owned: 0, baseSetSize: 287, percent: 0 }),
    ]);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "brothers" } });
    await waitFor(() => expect(screen.getByText("The Brothers' War")).toBeInTheDocument());
  });

  it("says how many matches are new to you", async () => {
    const onSearch = vi.fn().mockResolvedValue([
      set({ code: "bro", name: "The Brothers' War" }),
      set({ code: "eoe" }),
    ]);
    render(<SetIndexView sets={[set({ code: "eoe" })]} cardCount={1} onSearch={onSearch} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "war" } });
    await waitFor(() => expect(
      screen.getByText("2 collectible sets match · 1 of them is new to you"),
    ).toBeInTheDocument());
  });

  it("reads an empty result as a spelling rather than a gap in your collection", async () => {
    const onSearch = vi.fn().mockResolvedValue([]);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzzz" } });
    await waitFor(() => expect(screen.getByText("No collectible set matches zzzz")).toBeInTheDocument());
    expect(screen.getByText(/a spelling rather than a gap/)).toBeInTheDocument();
  });

  it("returns to your own sets when the search is cleared", async () => {
    const onSearch = vi.fn().mockResolvedValue([]);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    const field = screen.getByRole("searchbox");
    fireEvent.change(field, { target: { value: "zzzz" } });
    await waitFor(() => expect(screen.getByText("No collectible set matches zzzz")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: setsIndexCopy.noMatch.action }));
    await waitFor(() => expect(screen.getByText("Edge of Eternities")).toBeInTheDocument());
  });
});

describe("SetIndexView — completion is exact", () => {
  it("does not give the success treatment to 275 of 276", () => {
    render(
      <SetIndexView
        sets={[set({ owned: 275, baseSetSize: 276, percent: 100 })]}
        cardCount={275}
        onSearch={noSearch}
      />,
    );
    // --fg-body, not --success. The ratio brightened in addendum R2 §30 so that it outranks
    // the extras figure now printed under it; the success treatment is still exact.
    expect(screen.getByText("275 / 276 · 100%")).toHaveStyle({ color: "var(--fg-body)" });
  });

  it("gives it to a set that is genuinely complete", () => {
    render(
      <SetIndexView
        sets={[set({ owned: 276, baseSetSize: 276, percent: 100 })]}
        cardCount={276}
        onSearch={noSearch}
      />,
    );
    expect(screen.getByText("276 / 276 · 100%")).toHaveStyle({ color: "var(--success)" });
  });
});

describe("SetIndexView — a search in flight", () => {
  const never = () => new Promise<SetIndexRow[]>(() => {});

  it("keeps your own sets on the page until the first answer, with the count's line as a shape", async () => {
    let resolve: (rows: SetIndexRow[]) => void = () => {};
    const onSearch = vi.fn().mockImplementation(() => new Promise((r) => { resolve = r; }));
    render(<SetIndexView sets={[set({})]} cardCount={1200} onSearch={onSearch} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzzz" } });
    expect(screen.getByText("Edge of Eternities")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(setsIndexCopy.search.pending);
    expect(screen.queryByText("1 set · 1,200 cards")).toBeNull();
    // The words are a screen reader's; the page draws shapes and the field's busy edge.
    expect(screen.getByText(setsIndexCopy.search.pending)).toHaveClass("sr-only");
    expect(document.querySelector("[data-loading-shapes] .anim-skeleton")).not.toBeNull();
    expect(document.querySelector("[data-busy-edge]")).not.toBeNull();
    await waitFor(() => expect(onSearch).toHaveBeenCalled());
    resolve([]);
    await waitFor(() => expect(screen.getByText("No collectible set matches zzzz")).toBeInTheDocument());
    expect(screen.queryByText("Edge of Eternities")).toBeNull();
    // Every empty state takes a graphic (Hugh, 2026-12-22).
    expect(document.querySelector(".mb-\\[22px\\] svg")).not.toBeNull();
  });

  it("keeps the last results until the next ones land", async () => {
    const onSearch = vi.fn().mockResolvedValueOnce([set({ code: "dsk", name: "Duskmourn" })]).mockImplementation(never);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    const field = screen.getByRole("searchbox");
    fireEvent.change(field, { target: { value: "dusk" } });
    await waitFor(() => expect(screen.getByText("Duskmourn")).toBeInTheDocument());
    fireEvent.change(field, { target: { value: "duskm" } });
    expect(screen.getByText("Duskmourn")).toBeInTheDocument();
    expect(screen.getByRole("list")).toHaveAttribute("aria-busy", "true");
  });

  it("keeps a no-match under the query it answered, never the one still out", async () => {
    const onSearch = vi.fn().mockResolvedValueOnce([]).mockImplementation(never);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    const field = screen.getByRole("searchbox");
    fireEvent.change(field, { target: { value: "zzz" } });
    await waitFor(() => expect(screen.getByText("No collectible set matches zzz")).toBeInTheDocument());
    fireEvent.change(field, { target: { value: "zzzz" } });
    expect(screen.getByText("No collectible set matches zzz")).toBeInTheDocument();
    expect(screen.queryByText("No collectible set matches zzzz")).toBeNull();
  });

  it("keeps the first-run state until the first answer", () => {
    render(<SetIndexView sets={[]} cardCount={0} onSearch={never} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "dusk" } });
    expect(screen.getByText(setsIndexCopy.firstRun.heading)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(setsIndexCopy.search.pending);
  });

  it("never shows your own sets under a query the link arrived with", () => {
    search = "q=dusk";
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={never} />);
    expect(screen.queryByText("Edge of Eternities")).toBeNull();
    expect(screen.getByText(setsIndexCopy.search.pending)).toBeInTheDocument();
  });

  it("does not say 'no set called that' before the answer arrives", async () => {
    let resolve: (rows: SetIndexRow[]) => void = () => {};
    const onSearch = vi.fn().mockImplementation(() => new Promise((r) => { resolve = r; }));
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "dusk" } });
    // Pending is set the moment the reader types, before the debounce lets the query go:
    // the no-match copy must not stand in for an answer nobody has given yet.
    expect(screen.queryByText(/No set called/)).toBeNull();
    expect(screen.getByText("Looking…")).toBeInTheDocument();
    await waitFor(() => expect(onSearch).toHaveBeenCalled());
    resolve([set({ code: "dsk", name: "Duskmourn" })]);
    await waitFor(() => expect(screen.getByText("Duskmourn")).toBeInTheDocument());
  });

  it("does not describe a new search with the previous one's failure", async () => {
    const onSearch = vi.fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockImplementationOnce(() => new Promise(() => {}));
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    const field = screen.getByRole("searchbox");
    fireEvent.change(field, { target: { value: "a" } });
    await waitFor(() => expect(screen.getByText(/didn’t go through/)).toBeInTheDocument());
    fireEvent.change(field, { target: { value: "ab" } });
    expect(screen.queryByText(/didn’t go through/)).toBeNull();
  });
});

describe("SetIndexView — the search is in the URL", () => {
  it("runs a query the link arrived with", async () => {
    search = "q=blood";
    const onSearch = vi.fn().mockResolvedValue([set({ code: "bro", name: "The Brothers' War" })]);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    await waitFor(() => expect(onSearch).toHaveBeenCalledWith("blood"));
    expect(screen.getByRole("searchbox")).toHaveValue("blood");
  });

  it("writes the query to the URL so it can be shared", () => {
    const replaceState = vi.spyOn(window.history, "replaceState");
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={() => Promise.resolve([])} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "dusk" } });
    expect(replaceState).toHaveBeenCalledWith(null, "", "/collection/sets?q=dusk");
    replaceState.mockRestore();
  });
});

describe("SetIndexView — the search is debounced", () => {
  it("does not start a query per keystroke", async () => {
    // Every character previously started its own uncancellable server action; `latest`
    // discarded the answers, but the queries had already run.
    const onSearch = vi.fn().mockResolvedValue([]);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    const field = screen.getByRole("searchbox");
    fireEvent.change(field, { target: { value: "d" } });
    fireEvent.change(field, { target: { value: "du" } });
    fireEvent.change(field, { target: { value: "dusk" } });
    await waitFor(() => expect(onSearch).toHaveBeenCalled());
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("dusk");
  });
});

describe("SetIndexView — a query already searched this visit", () => {
  it("is served locally rather than read again", async () => {
    const onSearch = vi.fn().mockResolvedValue([set({ code: "eoe" })]);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    const field = screen.getByRole("searchbox");
    fireEvent.change(field, { target: { value: "eoe" } });
    await waitFor(() => expect(onSearch).toHaveBeenCalledTimes(1));
    fireEvent.change(field, { target: { value: "" } });
    fireEvent.change(field, { target: { value: "eoe" } });
    await waitFor(() => expect(screen.getByText("Edge of Eternities")).toBeInTheDocument());
    expect(onSearch).toHaveBeenCalledTimes(1);
  });
});

describe("SetIndexView — recovering from a failed search", () => {
  it("offers a retry that reissues the query, not one that clears it", async () => {
    const onSearch = vi.fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce([set({ code: "dsk", name: "Duskmourn" })]);
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={onSearch} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "dusk" } });
    await waitFor(() => expect(screen.getByText(/didn’t go through/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: setsIndexCopy.searchFailed.action }));
    await waitFor(() => expect(screen.getByText("Duskmourn")).toBeInTheDocument());
    expect(onSearch).toHaveBeenLastCalledWith("dusk");
  });

  it("does not leave a whitespace query in the URL", () => {
    // A query is standing, so clearing it to whitespace has a URL to write: the bare path.
    window.history.pushState(null, "", "/collection/sets?q=dusk");
    const replaceState = vi.spyOn(window.history, "replaceState");
    render(<SetIndexView sets={[set({})]} cardCount={1} onSearch={() => Promise.resolve([])} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "   " } });
    expect(replaceState).toHaveBeenCalledWith(null, "", "/collection/sets");
    replaceState.mockRestore();
  });
});

// Addendum R2 §30 — the extras figure is a figure, so it ranks under the figure of its own
// kind instead of trailing a code and a year at --fg-faint.
describe("SetIndexView — the extras figure", () => {
  const row = () => screen.getByRole("link", { name: /Edge of Eternities/ });

  it("prints it under the base ratio rather than beside the year", () => {
    render(<SetIndexView sets={[set({})]} cardCount={1200} onSearch={noSearch} />);
    expect(screen.getByText("4 / 123 extras")).toBeInTheDocument();
    expect(screen.queryByText(/EOE · 2026 · /)).toBeNull();
  });

  it("takes --fg-muted, never --fg-locked: it is text and owes 4.5:1", () => {
    render(<SetIndexView sets={[set({})]} cardCount={1200} onSearch={noSearch} />);
    expect(screen.getByText("4 / 123 extras")).toHaveStyle({ color: "var(--fg-muted)" });
  });

  // With both at --fg-muted the only ranking left between the two figures is 1px of type.
  it("brightens the base ratio to --fg-body so the two figures rank", () => {
    render(<SetIndexView sets={[set({})]} cardCount={1200} onSearch={noSearch} />);
    expect(screen.getByText("62 / 276 · 22%")).toHaveStyle({ color: "var(--fg-body)" });
  });

  it("shows the line when none of the extras are owned", () => {
    render(
      <SetIndexView sets={[set({ extrasOwned: 0, extrasTotal: 98 })]} cardCount={1200}
        onSearch={noSearch} />,
    );
    expect(screen.getByText("0 / 98 extras")).toBeInTheDocument();
  });

  // A finished base run with 119 extras outstanding must not read as a finished set.
  it("keeps the extras line muted on a complete row, where the ratio goes to --success", () => {
    render(
      <SetIndexView sets={[set({ owned: 276, percent: 100, extrasOwned: 18, extrasTotal: 123 })]}
        cardCount={1200} onSearch={noSearch} />,
    );
    expect(screen.getByText("276 / 276 · 100%")).toHaveStyle({ color: "var(--success)" });
    expect(screen.getByText("18 / 123 extras")).toHaveStyle({ color: "var(--fg-muted)" });
  });

  it("never prints 0 / 0 extras", () => {
    render(
      <SetIndexView sets={[set({ extrasOwned: 0, extrasTotal: 0 })]} cardCount={1200}
        onSearch={noSearch} />,
    );
    expect(screen.queryByText(/extras/)).toBeNull();
  });

  it("gives an unindexed row no second line at all", () => {
    render(
      <SetIndexView
        sets={[set({ baseSetSize: null, percent: null, extrasOwned: 0, extrasTotal: 0 })]}
        cardCount={1200}
        onSearch={noSearch}
      />,
    );
    expect(screen.getByText(setsIndexCopy.notIndexed.tag)).toBeInTheDocument();
    expect(screen.queryByText(/extras/)).toBeNull();
  });

  // The row is one <Link> with an explicit aria-label, which replaces everything its
  // descendants contribute — so a visible figure absent from it is announced to nobody.
  it("appends the figure to the row's accessible name", () => {
    render(<SetIndexView sets={[set({})]} cardCount={1200} onSearch={noSearch} />);
    expect(row()).toHaveAccessibleName(
      "Edge of Eternities: you have 62 of 276 in the checklist, and 4 of 123 extras",
    );
  });

  it("appends it to the zero-owned name too", () => {
    render(<SetIndexView sets={[set({ owned: 0, percent: 0 })]} cardCount={1200}
      onSearch={noSearch} />);
    expect(row()).toHaveAccessibleName(
      "Edge of Eternities: you have none of 276 in the checklist, and 4 of 123 extras",
    );
  });

  it("leaves the name alone when there is no figure to append", () => {
    render(<SetIndexView sets={[set({ extrasTotal: 0, extrasOwned: 0 })]} cardCount={1200}
      onSearch={noSearch} />);
    expect(row()).toHaveAccessibleName(
      "Edge of Eternities: you have 62 of 276 in the checklist",
    );
  });
});
