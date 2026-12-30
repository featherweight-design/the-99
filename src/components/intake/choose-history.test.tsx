import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ChooseHistoryPage, ChooseHistoryRow } from "../../lib/intake/history";
import { helpMeChooseHistoryCopy } from "../../lib/copy/help-me-choose-history";

const page = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock("../../app/decks/new/choose/history-actions", () => ({ chooseHistoryPage: page.fn }));

const { ChooseHistory } = await import("./choose-history");

const row = (id: string, at: string, over: Partial<ChooseHistoryRow> = {}): ChooseHistoryRow => ({
  id, at, state: "ok", words: `words ${id}`, free: false, thumbs: ["o1", "o2", "o3"], thumbArt: ["https://x/1.jpg", null, "https://x/3.jpg"],
  picks: 9, pool: 164, href: `/decks/new/choose?w=${id}&v=results&r=${id}&h=1`, ...over,
});
const A = row("a", "2026-10-13T21:40:00.000Z");
const B = row("b", "2026-10-02T09:00:00.000Z", { state: "nothing", thumbs: [], thumbArt: [], picks: 0 });
const C = row("c", "2026-09-30T09:00:00.000Z", { picks: 1, thumbs: ["o1"], thumbArt: [null] });
const firstPage = (rows: ChooseHistoryRow[], nextCursor: string | null = null): ChooseHistoryPage => ({ rows, nextCursor });

// jsdom draws no layout, so every element reads as not rendered (`offsetParent` null): this is how a test says "drawn".
const drawn = vi.spyOn(HTMLElement.prototype, "offsetParent", "get");
beforeEach(() => { page.fn.mockReset(); drawn.mockReturnValue(document.body); });
afterEach(() => { vi.useRealTimers(); });

describe("ChooseHistory", () => {
  it("lists runs under month headings as links named by the words, the date and the outcome", () => {
    render(<ChooseHistory layout="view" initial={firstPage([A, B, C])} />);
    const nav = screen.getByRole("navigation", { name: helpMeChooseHistoryCopy.listLabel });
    expect(within(nav).getByText("October 2026")).toBeTruthy();
    expect(within(nav).getByText("September 2026")).toBeTruthy();
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual([A.href, B.href, C.href]);
    expect(links[0].getAttribute("aria-label")).toBe("words a. October 13, 9 picks.");
    expect(links[1].getAttribute("aria-label")).toBe("words b. October 2, found nothing, no credit used.");
    expect(links[2].getAttribute("aria-label")).toBe("words c. September 30, 1 pick.");
    expect(within(links[1]).getByText(helpMeChooseHistoryCopy.row.nothing)).toBeTruthy();
    expect(screen.getByText(helpMeChooseHistoryCopy.foot)).toBeTruthy();
  });

  it("draws three thumbs for a run with picks, with the art where the catalog has it, and none for a run that found nothing", () => {
    const { container } = render(<ChooseHistory layout="view" initial={firstPage([A, B])} />);
    const [first, second] = container.querySelectorAll<HTMLElement>("[data-history-run]");
    const thumbs = first.querySelectorAll<HTMLElement>("span[aria-hidden] > span");
    expect(thumbs).toHaveLength(3);
    // The art is a layer of its own inside the thumb (ArtLayer), only where the catalog has a picture.
    const layer = (t: HTMLElement) => t.querySelector<HTMLElement>(":scope > *");
    expect(layer(thumbs[0])?.style.backgroundImage).toContain("https://x/1.jpg");
    expect(layer(thumbs[1])).toBeNull();
    expect(second.querySelectorAll("span[aria-hidden] > span")).toHaveLength(0);
  });

  it("preloads a placement's art only at the widths that draw it", () => {
    const realMatch = window.matchMedia;
    const RealImage = window.Image;
    const loaded: string[] = [];
    class SpyImage { set src(v: string) { loaded.push(v); } addEventListener() {} removeEventListener() {} decode() { return Promise.resolve(); } complete = false; }
    const at = (width: number) => (q: string) => ({
      matches: (/min-width:\s*1024px/.test(q) && width >= 1024) || (/max-width:\s*1023\.98px/.test(q) && width < 1024),
      media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    }) as unknown as MediaQueryList;
    try {
      window.Image = SpyImage as unknown as typeof Image;
      window.matchMedia = at(390);
      const hiddenColumn = render(<ChooseHistory layout="column" initial={firstPage([A])} />);
      expect(loaded).toEqual([]);
      hiddenColumn.unmount();
      render(<ChooseHistory layout="view" initial={firstPage([A])} />);
      expect(loaded.length).toBeGreaterThan(0);
    } finally {
      window.matchMedia = realMatch;
      window.Image = RealImage;
    }
  });

  it("puts focus back on the row that was opened, or on the heading when that run is on a later page", () => {
    sessionStorage.setItem("hmc-history-last-opened", "a");
    const first = render(<ChooseHistory layout="view" initial={firstPage([A, B])} />);
    expect(document.activeElement?.getAttribute("data-history-run")).toBe("a");
    first.unmount();
    sessionStorage.setItem("hmc-history-last-opened", "not-on-this-page");
    render(<ChooseHistory layout="view" initial={firstPage([A, B])} />);
    expect(document.activeElement?.tagName).toBe("H2");
    expect(sessionStorage.getItem("hmc-history-last-opened")).toBeNull();
  });

  it("says what will land here when the player has made no read", () => {
    render(<ChooseHistory layout="column" initial={firstPage([])} />);
    expect(screen.getByText(helpMeChooseHistoryCopy.empty.head)).toBeTruthy();
    expect(screen.getByText(helpMeChooseHistoryCopy.subEmpty)).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("offers a retry when the runs failed to read, and lists them once the retry lands", async () => {
    page.fn.mockResolvedValue(firstPage([A]));
    render(<ChooseHistory layout="view" initial={null} />);
    expect(screen.getByText(/didn’t load, but they’re still saved/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: helpMeChooseHistoryCopy.retry }));
    await waitFor(() => expect(screen.getByRole("link", { name: /words a/ })).toBeTruthy());
    expect(page.fn).toHaveBeenCalledWith(null);
  });

  it("pages with Show 20 more, drops a row it already drew, and removes the press at the end", async () => {
    page.fn.mockResolvedValue(firstPage([A, C], null));
    render(<ChooseHistory layout="view" initial={firstPage([A, B], "cur-1")} />);
    fireEvent.click(screen.getByRole("button", { name: helpMeChooseHistoryCopy.more }));
    await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(3));
    expect(page.fn).toHaveBeenCalledWith("cur-1");
    expect(screen.queryByRole("button", { name: helpMeChooseHistoryCopy.more })).toBeNull();
  });

  it("keeps the rows and says so when a page fails to load, and asks again on the next press", async () => {
    page.fn.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(firstPage([C]));
    render(<ChooseHistory layout="view" initial={firstPage([A], "cur-1")} />);
    fireEvent.click(screen.getByRole("button", { name: helpMeChooseHistoryCopy.more }));
    await waitFor(() => expect(screen.getByText(helpMeChooseHistoryCopy.moreFailed)).toBeTruthy());
    expect(screen.getAllByRole("link")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: helpMeChooseHistoryCopy.more }));
    await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(2));
  });

  it("lists a run in flight on top as reading, and settles it in place when the first page is read again", async () => {
    vi.useFakeTimers();
    const live = row("z", "2026-10-14T10:00:00.000Z", { state: "reading", thumbs: [], thumbArt: [], picks: 0 });
    const settled = row("z", "2026-10-14T10:00:00.000Z", { picks: 8 });
    page.fn.mockResolvedValue(firstPage([settled, A]));
    // C is an older row the poll's first page does not reach: it must stay drawn.
    render(<ChooseHistory layout="view" initial={firstPage([live, A, C])} />);
    expect(screen.getByText("reading")).toBeTruthy();
    expect(screen.getByText("now")).toBeTruthy();
    expect(screen.getAllByRole("link")[0].getAttribute("aria-label")).toBe("Running: words z. Opens the run’s waiting panel.");
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(page.fn).toHaveBeenCalledWith(null);
    expect(screen.queryByText("reading")).toBeNull();
    expect(screen.getAllByRole("link")[0].getAttribute("aria-label")).toBe("words z. October 14, 8 picks.");
    expect(screen.getAllByRole("link")).toHaveLength(3);
    // Settled, nothing is read again.
    page.fn.mockClear();
    await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
    expect(page.fn).not.toHaveBeenCalled();
  });

  it("settles in place under React strict mode too, whose mount, cleanup, mount cycle must not stop the poll", async () => {
    vi.useFakeTimers();
    const live = row("z", "2026-10-14T10:00:00.000Z", { state: "reading", thumbs: [], thumbArt: [], picks: 0 });
    page.fn.mockResolvedValue(firstPage([row("z", "2026-10-14T10:00:00.000Z", { picks: 8 })]));
    render(<StrictMode><ChooseHistory layout="view" initial={firstPage([live])} /></StrictMode>);
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(screen.queryByText("reading")).toBeNull();
  });

  it("asks again only after the last read has returned, so a slow answer never overtakes a newer one", async () => {
    vi.useFakeTimers();
    let release: (p: ChooseHistoryPage) => void = () => {};
    page.fn.mockImplementation(() => new Promise<ChooseHistoryPage>((r) => { release = r; }));
    render(<ChooseHistory layout="view" initial={firstPage([row("z", "2026-10-14T10:00:00.000Z", { state: "reading", thumbs: [], thumbArt: [], picks: 0 })])} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(9500); });
    expect(page.fn).toHaveBeenCalledTimes(1);
    await act(async () => { release(firstPage([row("z", "2026-10-14T10:00:00.000Z", { picks: 8 })])); });
    expect(screen.queryByText("reading")).toBeNull();
  });

  it("does not poll from the instance that is hidden (the phone's view and the column can both be mounted)", async () => {
    vi.useFakeTimers();
    drawn.mockReturnValue(null);
    render(<ChooseHistory layout="view" initial={firstPage([row("z", "2026-10-14T10:00:00.000Z", { state: "reading", thumbs: [], thumbArt: [], picks: 0 })])} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
    expect(page.fn).not.toHaveBeenCalled();
  });

  it("draws dates in UTC on the server, where the reader's zone is unknown, so hydration cannot mismatch", () => {
    const html = renderToString(<ChooseHistory layout="view" initial={firstPage([A])} />);
    expect(html).toContain("Oct 13 · 9:40 PM");
    expect(html).toContain("October 2026");
    expect(html).toContain("words a. October 13, 9 picks.");
  });

  it("shows the loading state while a retry reads, then the list", async () => {
    let release: (p: ChooseHistoryPage) => void = () => {};
    page.fn.mockImplementation(() => new Promise<ChooseHistoryPage>((r) => { release = r; }));
    render(<ChooseHistory layout="view" initial={null} />);
    fireEvent.click(screen.getByRole("button", { name: helpMeChooseHistoryCopy.retry }));
    await waitFor(() => expect(screen.getByText(helpMeChooseHistoryCopy.loading)).toBeTruthy());
    await act(async () => { release(firstPage([A])); });
    await waitFor(() => expect(screen.getByRole("link", { name: /words a/ })).toBeTruthy());
    expect(screen.queryByText(helpMeChooseHistoryCopy.loading)).toBeNull();
  });

  it("fades the column's foot only while rows remain below it", () => {
    const sh = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(500);
    const ch = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(200);
    const col = render(<ChooseHistory layout="column" initial={firstPage([A, B, C])} />);
    const nav = col.getByRole("navigation", { name: helpMeChooseHistoryCopy.listLabel });
    expect(nav.getAttribute("data-fade")).toBe("true");
    nav.scrollTop = 300; // scrolled to the end: 500 - 300 - 200 = 0 left
    fireEvent.scroll(nav);
    expect(nav.hasAttribute("data-fade")).toBe(false);
    col.unmount();
    // The phone's view does not scroll inside itself, so it never fades.
    const view = render(<ChooseHistory layout="view" initial={firstPage([A, B, C])} />);
    expect(view.getByRole("navigation", { name: helpMeChooseHistoryCopy.listLabel }).hasAttribute("data-fade")).toBe(false);
    sh.mockRestore(); ch.mockRestore();
  });

  it("lists each month's runs as list items, so a screen reader counts them", () => {
    render(<ChooseHistory layout="view" initial={firstPage([A, B, C])} />);
    expect(screen.getAllByRole("list")).toHaveLength(2);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("never polls while no run is in flight", async () => {
    vi.useFakeTimers();
    render(<ChooseHistory layout="column" initial={firstPage([A])} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
    expect(page.fn).not.toHaveBeenCalled();
  });

  it("draws the column's smaller targets and the view's 44px ones from the same component", () => {
    const col = render(<ChooseHistory layout="column" initial={firstPage([A], "c")} />);
    expect(col.getByRole("button", { name: helpMeChooseHistoryCopy.more }).className).toContain("min-h-[30px]");
    col.unmount();
    const view = render(<ChooseHistory layout="view" initial={firstPage([A], "c")} />);
    expect(view.getByRole("button", { name: helpMeChooseHistoryCopy.more }).className).toContain("min-h-[44px]");
    expect(view.container.textContent).toContain("›");
  });
});
