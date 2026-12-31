import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const nav = vi.hoisted(() => ({ refresh: vi.fn() }));
const save = vi.hoisted(() => vi.fn());
const closeOffer = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: nav.refresh, push: vi.fn() }), usePathname: () => "/" }));
vi.mock("../../app/settings/feed-actions", () => ({ saveFeedKinds: save, closeFeedOfferAction: closeOffer }));
vi.mock("../cards/card-detail-provider", async () => (await import("../../test/card-detail-mock")).withSplitHooks({ useCardDetailIfAny: () => null }));

import { FEED_SHOWN, TEASE_ORDER, WhatsNew, feedGroups, teasedKinds } from "./whats-new";
import type { FeedView, HomeFeed } from "../../lib/feed/home";
import { feedCopy, feedSheetCopy } from "../../lib/copy/feed";
import { NEWS_SETTINGS_HREF } from "../../lib/feed/kinds";

const NOW = "2026-10-22T12:00:00.000Z";
const view = (n: number, hoursAgo: number, o: Partial<FeedView> = {}): FeedView => ({
  key: `k${n}`, kind: "new-set", at: new Date(Date.parse(NOW) - hoursAgo * 3_600_000).toISOString(), unseen: false,
  card: null, friend: null, href: `/collection/sets/s${n}`, opens: null, outbound: null, name: `Set ${n}`, setSize: null, owned: null, drop: null, combo: null, answer: null, askable: false, ...o,
});
const chosen = (items: FeedView[], o: Partial<Extract<HomeFeed, { chosen: true }>> = {}): HomeFeed => ({ chosen: true, on: ["new-set"], items, unseen: 0, lead: null, ...o });

beforeEach(() => {
  save.mockReset();
  closeOffer.mockReset();
  nav.refresh.mockReset();
});

describe("WhatsNew, Upcoming drops", () => {
  const drop = (n: number, o: Partial<FeedView> = {}): FeedView => view(n, 30, {
    kind: "secret-lair", name: null, href: null, outbound: `/out/wizards/c${n}`, unseen: true,
    post: { title: `Drop ${n}`, summary: "Four decks.", hero: null, lists: null, sale: { date: "2026-10-26", at: "2026-10-26T17:00:00.000Z", preQueueAt: null, zone: "America/Los_Angeles" } }, ...o,
  });
  it("draws the group above the rows, and labels the rest even when only one day holds rows", () => {
    const { container } = render(<WhatsNew feed={chosen([view(1, 2), view(2, 3)], { upcoming: [drop(9)] })} now={NOW} zone="America/New_York" />);
    const labels = [...container.querySelectorAll("p")].map((p) => p.textContent).filter((t) => [feedCopy.home.upcoming, "Today", "Earlier"].includes(t ?? ""));
    expect(labels).toEqual([feedCopy.home.upcoming, "Today"]);
    expect(screen.getByText("Drop 9")).toBeInTheDocument();
    expect(screen.getByText("On sale Mon Oct 26, 1 p.m. your time")).toBeInTheDocument();
  });
  it("stands alone in the box when the window holds nothing else, and is not the quiet box", () => {
    const { container } = render(<WhatsNew feed={chosen([], { upcoming: [drop(9)] })} now={NOW} zone="America/New_York" />);
    expect(container.querySelector("[data-whats-new]")!.getAttribute("data-whats-new")).toBe("items");
    expect(screen.queryByText(feedCopy.home.quietLead)).toBeNull();
  });
  it("keeps the five-row count for the rows below it", () => {
    render(<WhatsNew feed={chosen([1, 2, 3, 4, 5, 6].map((n) => view(n, 2)), { upcoming: [drop(9), drop(10)] })} now={NOW} />);
    expect(screen.getByText(feedCopy.home.showAll(6))).toBeInTheDocument();
  });
  it("counts an unseen drop in the head", () => {
    render(<WhatsNew feed={chosen([], { upcoming: [drop(9)], unseen: 1 })} now={NOW} />);
    expect(screen.getByText(feedCopy.home.newCount(1))).toBeInTheDocument();
  });
  it("draws no group when there are no drops", () => {
    render(<WhatsNew feed={chosen([view(1, 2)], { upcoming: [] })} now={NOW} />);
    expect(screen.queryByText(feedCopy.home.upcoming)).toBeNull();
  });
});

describe("WhatsNew, kinds on", () => {
  it("keeps the rail's compact rows by default, and the wide rows at every width with `wide` (Quiet Home)", () => {
    const rows = (c: HTMLElement) => [...c.querySelectorAll("[data-feed-item]")];
    const compact = render(<WhatsNew feed={chosen([view(1, 2)])} now={NOW} />);
    expect(rows(compact.container).length).toBeGreaterThan(0);
    expect(rows(compact.container).every((r) => r.className.includes("md:max-[1179px]:grid-cols-[46px_minmax(0,1fr)_auto]"))).toBe(true);
    compact.unmount();
    const wide = render(<WhatsNew feed={chosen([view(1, 2)])} now={NOW} wide />);
    expect(rows(wide.container).length).toBeGreaterThan(0);
    expect(rows(wide.container).every((r) => !r.className.includes("max-[1179px]") && r.className.includes("md:grid-cols-[46px_minmax(0,1fr)_auto]"))).toBe(true);
  });

  it("shows five, then Show all N opens the sheet and leaves the rail at five", () => {
    const items = Array.from({ length: 9 }, (_, i) => view(i, i + 1));
    render(<WhatsNew feed={chosen(items, { unseen: 3 })} now={NOW} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(FEED_SHOWN);
    expect(screen.getByText("4 more")).toBeInTheDocument();
    expect(screen.getByText("· 3 new")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Choose notifications/ })).toHaveAttribute("href", NEWS_SETTINGS_HREF);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show all 9" }));
    const dialog = screen.getByRole("dialog", { name: feedSheetCopy.title });
    expect(dialog.querySelectorAll("li")).toHaveLength(9);
    expect(screen.getAllByRole("listitem").filter((li) => !dialog.contains(li))).toHaveLength(FEED_SHOWN);
  });

  it("closes the sheet on Esc and on its ✕", () => {
    const items = Array.from({ length: 7 }, (_, i) => view(i, i + 1));
    render(<WhatsNew feed={chosen(items)} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: "Show all 7" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show all 7" }));
    fireEvent.click(screen.getByRole("button", { name: feedSheetCopy.close }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a chip narrows the sheet to its kind, and the head count stays the total", () => {
    const items = [view(1, 2), view(2, 3), view(3, 4), view(4, 5), view(5, 6), view(6, 7, { kind: "price-drop" })];
    render(<WhatsNew feed={chosen(items, { on: ["new-set", "price-drop"] })} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: "Show all 6" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /Price drops/ }));
    expect(dialog.querySelectorAll("li")).toHaveLength(1);
    expect(within(dialog).getAllByText(/^6/).length).toBeGreaterThan(0);
    fireEvent.click(within(dialog).getByRole("button", { name: /^All/ }));
    expect(dialog.querySelectorAll("li")).toHaveLength(6);
  });

  it("draws no footer at five or fewer, and no count with nothing unseen", () => {
    render(<WhatsNew feed={chosen([view(1, 2), view(2, 3)])} now={NOW} />);
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
    expect(screen.queryByText(/· \d+ new/)).toBeNull();
  });

  it("labels Today and Earlier only when the shown list holds both", () => {
    const { rerender } = render(<WhatsNew feed={chosen([view(1, 2), view(2, 30)])} now={NOW} />);
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.getByText("Earlier")).toBeInTheDocument();
    rerender(<WhatsNew feed={chosen([view(1, 2), view(2, 3)])} now={NOW} />);
    expect(screen.queryByText("Today")).toBeNull();
  });

  it("groups only the shown rows", () => {
    const items = [...Array.from({ length: 5 }, (_, i) => view(i, i + 1)), view(9, 40)];
    expect(feedGroups(items, NOW, false)).toMatchObject({ earlier: [], hidden: 1 });
    expect(feedGroups(items, NOW, true).earlier.map((i) => i.key)).toEqual(["k9"]);
  });

  it("says nothing is new and teases two kinds that are on, beside the fan, with the Settings link (empty handoff, B)", () => {
    const { container } = render(<WhatsNew feed={chosen([], { on: ["new-set", "price-drop"] })} now={NOW} />);
    expect(container.querySelector("[data-feed-quiet]")!.textContent).toBe(
      "Nothing new right now. We’ll tell you here when a wishlist card gets cheaper or a new set comes out.",
    );
    expect(container.querySelector("[data-feed-quiet-fan]")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("link", { name: /Choose notifications/ })).toBeInTheDocument();
  });

  it("teases only two kinds, never the whole list, in tease order", () => {
    const { container } = render(<WhatsNew feed={chosen([], { on: [...TEASE_ORDER].reverse() })} now={NOW} />);
    expect(container.querySelector("[data-feed-quiet]")!.textContent).toBe(
      "Nothing new right now. We’ll tell you here when a precon drops or a friend has a spare you want.",
    );
  });

  it("teases one kind alone when one is on", () => {
    const { container } = render(<WhatsNew feed={chosen([], { on: ["wizards-news"] })} now={NOW} />);
    expect(container.querySelector("[data-feed-quiet]")!.textContent).toBe("Nothing new right now. We’ll tell you here when Wizards has news.");
  });

  it("draws the back plate's combo glyph in the plate's faint ink, not its own --fact", () => {
    const { container } = render(<WhatsNew feed={chosen([], { on: ["new-set", "combo"] })} now={NOW} />);
    const back = container.querySelector("[data-feed-quiet-fan]")!.firstElementChild!;
    expect(back.className).toContain("--fg-faint");
    expect(back.querySelector("svg")!.parentElement!.className).toContain("![color:currentColor]");
  });

  it("picks the first two kinds on in tease order", () => {
    expect(teasedKinds(["combo", "secret-lair", "new-set", "spare-request"])).toEqual(["secret-lair", "spare-request"]);
    expect(teasedKinds([])).toEqual([]);
  });

  it("teases a friend asking to see your spares when that kind alone is on", () => {
    expect(teasedKinds(["spare-share"])).toEqual(["spare-share"]);
    const { container } = render(<WhatsNew feed={chosen([], { on: ["spare-share"] })} now={NOW} />);
    expect(container.querySelector("[data-feed-quiet]")!.textContent).toBe("Nothing new right now. We’ll tell you here when a friend asks to see your spares.");
  });

  it("draws nothing under a lead that was the only item", () => {
    const { container } = render(<WhatsNew feed={chosen([], { lead: view(1, 1, { unseen: true }), unseen: 1 })} now={NOW} />);
    expect(container.querySelector("[data-whats-new]")).toBeNull();
  });
});

describe("WhatsNew, nothing in the window and something to offer (small items 5, Offer-Empty)", () => {
  const o = feedCopy.home.offer;
  const OFFER = ["new-set", "new-precon", "price-drop", "trade-match", "combo"] as const;
  // A reader who never chose, with default-on kinds on; and one with every kind off.
  const empty: HomeFeed = { chosen: false, offer: [...OFFER], on: ["secret-lair", "spare-request"] };
  const allOff: HomeFeed = { chosen: false, offer: [...OFFER], on: [] };
  const line = (container: HTMLElement) => container.querySelector("[data-feed-offer]");
  const pick = () => fireEvent.click(screen.getByRole("button", { name: /Pick/ }));

  it("draws the quiet line naming the kinds on, then the offer line under its rule, and no opt-in panel", () => {
    const { container } = render(<WhatsNew feed={empty} now={NOW} />);
    expect(container.querySelector("[data-whats-new=quiet]")).not.toBeNull();
    expect(container.querySelector("[data-feed-quiet]")!.textContent).toBe(
      `${feedCopy.home.quietLead} We’ll tell you here when a Secret Lair drop is announced or a friend asks for your spare.`,
    );
    expect(line(container)?.getAttribute("data-feed-offer")).toBe("closed");
    expect(line(container)?.className).toContain("border-top");
    // The quiet line first, the offer line last in the box.
    expect(line(container)?.previousElementSibling).toBe(container.querySelector("[data-feed-quiet]"));
    expect(line(container)?.parentElement?.lastElementChild).toBe(line(container));
    expect(container.querySelector("[data-feed-opt-in]")).toBeNull();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByRole("link", { name: /Choose notifications/ })).toBeNull();
  });

  it("with no kind on, draws the offer line alone, with no quiet line and no rule", () => {
    const { container } = render(<WhatsNew feed={allOff} now={NOW} />);
    expect(container.querySelector("[data-whats-new=offer]")).not.toBeNull();
    expect(container.querySelector("[data-feed-quiet]")).toBeNull();
    expect(line(container)?.getAttribute("data-feed-offer")).toBe("closed");
    expect(line(container)?.className ?? "").not.toContain("border-top");
  });

  it("after its ✕, the quiet line alone", async () => {
    closeOffer.mockResolvedValue({ ok: true, changed: true });
    const { container } = render(<WhatsNew feed={empty} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: o.closeAria }));
    expect(line(container)).toBeNull();
    expect(container.querySelector("[data-feed-quiet]")!.textContent).toContain(feedCopy.home.tease["secret-lair"]);
    await waitFor(() => expect(closeOffer).toHaveBeenCalledTimes(1));
  });

  it("after its ✕ with no kind on, the off line and the head's way back (small items 6, item 6)", async () => {
    closeOffer.mockResolvedValue({ ok: true, changed: true });
    const { container } = render(<WhatsNew feed={allOff} now={NOW} />);
    expect(screen.queryByRole("link", { name: /Choose notifications/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: o.closeAria }));
    expect(line(container)).toBeNull();
    expect(container.querySelector("[data-feed-quiet]")!.textContent).toBe(`${feedCopy.home.offLead} ${feedCopy.home.offRest}`);
    expect(screen.getByRole("link", { name: /Choose notifications/ })).toHaveAttribute("href", NEWS_SETTINGS_HREF);
    await waitFor(() => expect(closeOffer).toHaveBeenCalledTimes(1));
  });

  it("stacks the closed offer: Pick ▾ layered over the ✕'s phone hit box where they meet (small items 6, 6b)", () => {
    render(<WhatsNew feed={allOff} now={NOW} />);
    expect(screen.getByRole("button", { name: new RegExp(o.pick) }).className).toContain("z-[2]");
  });

  it("a reader with every kind off after a choice sees the off line and the way back from the start", () => {
    const { container } = render(<WhatsNew feed={{ chosen: true, on: [], items: [], unseen: 0, lead: null }} now={NOW} />);
    expect(line(container)).toBeNull();
    expect(container.querySelector("[data-feed-quiet-fan]")).toBeNull();
    expect(container.querySelector("[data-feed-quiet]")!.textContent).toBe(`${feedCopy.home.offLead} ${feedCopy.home.offRest}`);
    expect(screen.getByRole("link", { name: /Choose notifications/ })).toBeInTheDocument();
  });

  it("puts the line back, and takes the off line away, when the ✕'s write throws", async () => {
    closeOffer.mockRejectedValue(new Error("down"));
    const { container } = render(<WhatsNew feed={allOff} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: o.closeAria }));
    expect(await screen.findByRole("alert")).toHaveTextContent(feedCopy.news.failed);
    expect(line(container)).not.toBeNull();
    expect(container.querySelector("[data-feed-quiet]")).toBeNull();
  });

  it("Pick opens every kind unchecked, and Show these waits for a choice", () => {
    render(<WhatsNew feed={empty} now={NOW} />);
    pick();
    expect(screen.getAllByRole("checkbox")).toHaveLength(OFFER.length);
    for (const box of screen.getAllByRole("checkbox")) expect(box).not.toBeChecked();
    expect(screen.getByRole("button", { name: o.save })).toBeDisabled();
  });

  it("saves the chosen kinds through Settings' action, then refreshes Home", async () => {
    save.mockResolvedValue({ ok: true, changed: true });
    render(<WhatsNew feed={allOff} now={NOW} />);
    pick();
    fireEvent.click(screen.getByRole("checkbox", { name: /New sets/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Combos you can make/ }));
    fireEvent.click(screen.getByRole("button", { name: o.save }));
    await waitFor(() => expect(nav.refresh).toHaveBeenCalled());
    // With the kinds the page offered, so a kind that came available since keeps what it had.
    expect(save).toHaveBeenCalledWith(["new-set", "combo"], [...OFFER]);
  });

  it("says so when the save fails, and stays", async () => {
    save.mockResolvedValue({ ok: false, reason: "invalid" });
    render(<WhatsNew feed={empty} now={NOW} />);
    pick();
    fireEvent.click(screen.getByRole("checkbox", { name: /New sets/ }));
    fireEvent.click(screen.getByRole("button", { name: o.save }));
    expect(await screen.findByRole("alert")).toHaveTextContent(feedCopy.news.failed);
    // A refusal redraws the page, so the boxes offered are the current ones.
    expect(nav.refresh).toHaveBeenCalled();
  });

  it("holds the boxes while a save is in flight, so the visible choice is the saved one", async () => {
    let finish!: (v: unknown) => void;
    save.mockReturnValue(new Promise((r) => (finish = r)));
    render(<WhatsNew feed={empty} now={NOW} />);
    pick();
    fireEvent.click(screen.getByRole("checkbox", { name: /New sets/ }));
    fireEvent.click(screen.getByRole("button", { name: o.save }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: /Combos you can make/ })).toHaveAttribute("aria-busy", "true"));
    // A change while the write is out is ignored: the visible choice stays the saved one.
    fireEvent.click(screen.getByRole("checkbox", { name: /Combos you can make/ }));
    expect(screen.getByRole("checkbox", { name: /Combos you can make/ })).not.toBeChecked();
    finish({ ok: true, changed: true });
  });

  it("starts over when the offer changes: a box the page no longer offers leaves, and nothing comes back ticked", () => {
    const { rerender } = render(<WhatsNew feed={empty} now={NOW} />);
    pick();
    fireEvent.click(screen.getByRole("checkbox", { name: /Combos you can make/ }));
    rerender(<WhatsNew feed={{ ...empty, offer: ["new-set", "new-precon", "price-drop", "trade-match"] }} now={NOW} />);
    pick();
    expect(screen.queryByRole("checkbox", { name: /Combos you can make/ })).toBeNull();
    rerender(<WhatsNew feed={empty} now={NOW} />);
    pick();
    expect(screen.getByRole("checkbox", { name: /Combos you can make/ })).not.toBeChecked();
  });
});

describe("WhatsNew, never chosen: the offer line (announcements call 3)", () => {
  const o = feedCopy.home.offer;
  const OFFER = ["new-set", "price-drop", "combo"] as const;
  const never = (items: FeedView[], extra: Partial<Extract<HomeFeed, { chosen: true }>> = {}) => chosen(items, { offer: [...OFFER], ...extra });
  const line = (container: HTMLElement) => container.querySelector("[data-feed-offer]");

  it("ends the rows with the line, Pick ▾ and a ✕, and draws no boxes until Pick", () => {
    const { container } = render(<WhatsNew feed={never([view(1, 2), view(2, 3)])} now={NOW} />);
    expect(line(container)?.getAttribute("data-feed-offer")).toBe("closed");
    expect(line(container)?.textContent).toContain(o.lead);
    // It names only the kinds this reader can pick, never one they cannot get.
    expect(line(container)?.textContent).toContain("New sets, price drops on your wishlist, and combos you can make.");
    expect(line(container)?.textContent).not.toContain(feedCopy.home.quietName["trade-match"]);
    // Last in the box, under the rows.
    expect(line(container)?.parentElement?.lastElementChild).toBe(line(container));
    expect(screen.getByRole("button", { name: /Pick/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: o.closeAria })).toBeTruthy();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });

  // The loader answers an empty window `chosen: false` (above), so a `chosen: true` view with no rows never carries it.
  it("follows the rows in an items view: none under a chosen quiet line, and none under a lead with nothing else", () => {
    const { container, rerender } = render(<WhatsNew feed={never([])} now={NOW} />);
    expect(container.querySelector("[data-feed-quiet]")).not.toBeNull();
    expect(line(container)).toBeNull();
    rerender(<WhatsNew feed={never([], { lead: view(9, 1) })} now={NOW} />);
    expect(container.querySelector("[data-whats-new]")).toBeNull();
    expect(line(container)).toBeNull();
  });

  it("draws no line once the reader has chosen (no offer), and none with an empty offer", () => {
    const { container, rerender } = render(<WhatsNew feed={chosen([view(1, 2)])} now={NOW} />);
    expect(line(container)).toBeNull();
    rerender(<WhatsNew feed={chosen([view(1, 2)], { offer: [] })} now={NOW} />);
    expect(line(container)).toBeNull();
  });

  it("Pick opens the shipped boxes in place, every box empty, with Show these, and focuses the first", () => {
    const { container } = render(<WhatsNew feed={never([view(1, 2)])} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: /Pick/ }));
    expect(line(container)?.getAttribute("data-feed-offer")).toBe("open");
    expect(line(container)?.textContent).toContain(o.openRest);
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(OFFER.length);
    for (const box of boxes) expect(box).not.toBeChecked();
    expect(document.activeElement).toBe(boxes[0]);
    expect(screen.getByRole("button", { name: feedCopy.home.offer.save })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Pick/ })).toBeNull();
  });

  it("Show these saves the ticked kinds through Settings' action, scoped to the offer, then refreshes", async () => {
    save.mockResolvedValue({ ok: true, changed: true });
    render(<WhatsNew feed={never([view(1, 2)])} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: /Pick/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Combos you can make/ }));
    fireEvent.click(screen.getByRole("button", { name: feedCopy.home.offer.save }));
    await waitFor(() => expect(nav.refresh).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith(["combo"], [...OFFER]);
    expect(closeOffer).not.toHaveBeenCalled();
  });

  it("✕ saves an empty choice: the line leaves at once, focus goes to the head, and Home refreshes", async () => {
    closeOffer.mockResolvedValue({ ok: true, changed: true });
    const { container } = render(<WhatsNew feed={never([view(1, 2)])} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: o.closeAria }));
    expect(line(container)).toBeNull();
    expect(document.activeElement?.id).toBe("home-whats-new");
    await waitFor(() => expect(nav.refresh).toHaveBeenCalled());
    expect(closeOffer).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
  });

  it("✕ on the opened boxes saves the empty choice too", async () => {
    closeOffer.mockResolvedValue({ ok: true, changed: true });
    const { container } = render(<WhatsNew feed={never([view(1, 2)])} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: /Pick/ }));
    fireEvent.click(screen.getByRole("button", { name: o.closeAria }));
    expect(line(container)).toBeNull();
    await waitFor(() => expect(closeOffer).toHaveBeenCalledTimes(1));
  });

  it("puts the line back with the reason when the ✕'s write throws", async () => {
    closeOffer.mockRejectedValue(new Error("down"));
    const { container } = render(<WhatsNew feed={never([view(1, 2)])} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: o.closeAria }));
    expect(await screen.findByRole("alert")).toHaveTextContent(feedCopy.news.failed);
    expect(line(container)).not.toBeNull();
    expect(nav.refresh).not.toHaveBeenCalled();
  });
});

describe("WhatsNew, the Past announcements entry (small items 11, item 3)", () => {
  const entry = (c: HTMLElement) => c.querySelector<HTMLAnchorElement>("[data-feed-archive-entry]");

  it("stands left of Show all in the foot, and goes to /announcements", () => {
    const items = Array.from({ length: FEED_SHOWN + 2 }, (_, i) => view(i, i + 1));
    const { container } = render(<WhatsNew feed={chosen(items)} now={NOW} archive />);
    const foot = container.querySelector("[data-feed-footer]")!;
    expect(entry(container)).toHaveAttribute("href", "/announcements");
    // Clear all sits between them (the clear-all handoff): the entry, then Clear all and Show all in the foot's right group.
    expect([...foot.children].map((c) => c.textContent)).toEqual(["Past announcements›", `Clear allShow all ${items.length}`]);
  });

  it("keeps the foot for the entry alone when every row fits, and draws it under the quiet line", () => {
    const { container, unmount } = render(<WhatsNew feed={chosen([view(1, 2)])} now={NOW} archive />);
    expect(entry(container)).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
    unmount();
    const quiet = render(<WhatsNew feed={chosen([])} now={NOW} archive />);
    expect(entry(quiet.container)).not.toBeNull();
  });

  it("is absent while announcements are off for the reader, and the rows keep their ✕", () => {
    const { container } = render(<WhatsNew feed={chosen([view(1, 2)])} now={NOW} />);
    expect(entry(container)).toBeNull();
    expect(container.querySelector("[data-feed-footer]")).toBeNull();
    expect(screen.getAllByRole("button", { name: /Hide/ })).toHaveLength(1);
  });
});
