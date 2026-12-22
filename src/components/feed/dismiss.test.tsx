// The ✕ on What's new, its lead story and Waiting on you (Hugh's ruling 2026-10-27): each surface ends its action line
// with the ✕ (small items board `Dismiss-X`), 44px on a phone and 32px from desktop with a 44px coarse hit, the press hides the item at once under the key the server
// keeps (Home's own key; an ask by `ask:<request id>`), the count follows, and a failed write brings the row back with
// the toast.
import { useEffect } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ dismiss: vi.fn(), clear: vi.fn(), restore: vi.fn() }));
vi.mock("../../app/feed-dismiss-actions", () => ({ dismissFeedItemAction: m.dismiss, clearFeedItemsAction: m.clear, restoreFeedItemsAction: m.restore }));
vi.mock("../../app/settings/feed-actions", () => ({ saveFeedKinds: vi.fn() }));
vi.mock("../../app/friends/spare-actions", () => ({ answerSpareAction: vi.fn() }));
vi.mock("../cards/card-detail-provider", async () => (await import("../../test/card-detail-mock")).withSplitHooks({ useCardDetailIfAny: () => null }));
const capture = vi.hoisted(() => vi.fn());
vi.mock("../../lib/analytics/posthog", () => ({ captureEngagement: capture, captureToolEvent: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => "/" }));

import { WhatsNew } from "../home/whats-new";
import { LeadSlot } from "../home/lead-story";
import { HeldLeadProvider, useHeldLead } from "../home/held-lead";
import { nextDismiss } from "./dismiss";
import { WaitingOnYou } from "../social/waiting-on-you";
import { FeedItemRow } from "./feed-item";
import { FeedSheet } from "./feed-sheet";
import type { FeedView, HomeFeed } from "../../lib/feed/home";
import type { WaitingRow } from "../../lib/social/waiting";
import { bandName } from "../decks/deck-box";
import { feedCopy } from "../../lib/copy/feed";
import { socialCopy } from "../../lib/copy/social";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";

const d = feedCopy.home.dismiss;
const w = socialCopy.waiting;
const NOW = "2026-10-22T12:00:00.000Z";
const view = (n: number, o: Partial<FeedView> = {}): FeedView => ({
  key: `set:s${n}`, kind: "new-set", at: new Date(Date.parse(NOW) - (n + 1) * 3_600_000).toISOString(), unseen: true,
  card: null, friend: null, href: `/collection/sets/s${n}`, opens: null, name: `Set ${n}`, setSize: null, owned: null, drop: null, combo: null,
  answer: null, askable: false, outbound: null, ...o,
});
const feed = (items: FeedView[], lead: FeedView | null = null): HomeFeed => ({
  chosen: true, on: ["new-set"], items, unseen: items.filter((i) => i.unseen).length + (lead?.unseen ? 1 : 0), lead,
});
const titleOf = (n: number) => feedCopy.home.title.newSet(`Set ${n}`);

beforeEach(() => {
  capture.mockReset();
  m.dismiss.mockReset();
  m.dismiss.mockResolvedValue({ ok: true });
  m.clear.mockReset();
  m.clear.mockImplementation(async (keys: string[]) => ({ ok: true, cleared: keys }));
  m.restore.mockReset();
  m.restore.mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("the ✕ itself", () => {
  it("ends the action line: in flow at ml-auto, 44px on a phone, 32px from desktop with a 44px coarse hit, named for the item", () => {
    const onDismiss = vi.fn();
    render(<ul><FeedItemRow item={view(1)} now={NOW} onDismiss={onDismiss} /></ul>);
    const x = screen.getByRole("button", { name: plain(d.aria(titleOf(1))) });
    const cls = x.className.split(/\s+/);
    for (const c of ["ml-auto", "h-[44px]", "w-[44px]", "md:h-[32px]", "md:w-[32px]", "mr-[-10px]", "md:mr-[-6px]", "relative", "pointer-coarse:after:h-[44px]", "pointer-coarse:after:w-[44px]"]) {
      expect(cls).toContain(c);
    }
    expect(cls).not.toContain("absolute");
    expect(x.parentElement!.hasAttribute("data-feed-actions")).toBe(true);
    fireEvent.click(x);
    expect(onDismiss).toHaveBeenCalledWith(x);
  });

  it("is not drawn without a dismiss, and no text column keeps a reserve for it", () => {
    const { container, rerender } = render(<ul><FeedItemRow item={view(1)} now={NOW} /></ul>);
    expect(container.querySelector("[data-feed-dismiss]")).toBeNull();
    rerender(<ul><FeedItemRow item={view(1)} now={NOW} onDismiss={() => {}} /></ul>);
    expect(screen.getByText(titleOf(1)).parentElement!.className).not.toMatch(/pr-\[/);
    expect(container.querySelector("[data-feed-actions]")!.className).not.toMatch(/pr-\[/);
  });

  it("holds the lead's ✕ in the card's top right corner (Q17 A), reserving its width on the text column", () => {
    const { container } = render(<LeadSlot lead={view(9, { key: "item:0f4b1c9e-1d2a-4c3b-8e5f-6a7b8c9d0e1f" })} now={NOW} />);
    expect(screen.getByRole("heading", { level: 3 }).parentElement!.className).toMatch(/pr-\[/);
    const corner = container.querySelector("[data-lead-x]")!;
    expect(corner.hasAttribute("data-feed-dismiss") || corner.querySelector("[data-feed-dismiss]") !== null).toBe(true);
    expect(corner.className).toContain("top-[6px]");
    expect(container.querySelector("[data-lead-actions] [data-feed-dismiss]")).toBeNull();
  });
});

describe("What's new on Home", () => {
  it("hides the row at once, sends Home's key, and takes it off the new count", async () => {
    render(<WhatsNew feed={feed([view(1), view(2)])} now={NOW} />);
    expect(screen.getByText(feedCopy.home.newCount(2), { exact: false })).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(d.aria(titleOf(1))) })); });
    expect(m.dismiss).toHaveBeenCalledWith("set:s1");
    expect(screen.queryByText(titleOf(1))).toBeNull();
    expect(screen.getByText(titleOf(2))).toBeInTheDocument();
    expect(screen.getByText(feedCopy.home.newCount(1), { exact: false })).toBeInTheDocument();
  });

  it("styles the next ✕'s ring as a 2px accent with radius 8, and a keyboard press carries it there", async () => {
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => { cb(0); return 0; });
    render(<WhatsNew feed={feed([view(1), view(2)])} now={NOW} />);
    const first = screen.getByRole("button", { name: plain(d.aria(titleOf(1))) });
    const second = screen.getByRole("button", { name: plain(d.aria(titleOf(2))) });
    // A 32px square on the ✕ (focus rule, icon class): 6px inside the phone's 44px box, on the desktop's 32px box. An outline,
    // never none: forced-colors mode repaints it in a system color.
    expect(second.className.split(/\s+/)).toEqual(expect.arrayContaining(["rounded-[8px]", "focus-visible:outline-[color:var(--accent)]", "focus-visible:-outline-offset-[6px]", "md:focus-visible:outline-offset-0"]));
    expect(second.className).not.toContain("focus-visible:outline-none");
    // A keyboard press leaves the pressed ✕ :focus-visible; the ring rides a marker, since a scripted focus does not match it.
    const matches = vi.spyOn(first, "matches").mockImplementation((q: string) => q === ":focus-visible");
    await act(async () => { fireEvent.click(first); });
    expect(document.activeElement).toBe(second);
    expect(second).toHaveAttribute("data-ring");
    expect(second.className.split(/\s+/)).toEqual(expect.arrayContaining(["data-[ring]:outline-[color:var(--accent)]", "data-[ring]:-outline-offset-[6px]", "md:data-[ring]:outline-offset-0"]));
    act(() => { second.blur(); });
    expect(second).not.toHaveAttribute("data-ring");
    matches.mockRestore();
    raf.mockRestore();
  });

  it("moves focus to the next ✕ without the ring after a pointer press", async () => {
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => { cb(0); return 0; });
    render(<WhatsNew feed={feed([view(1), view(2)])} now={NOW} />);
    const second = screen.getByRole("button", { name: plain(d.aria(titleOf(2))) });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(d.aria(titleOf(1))) })); });
    expect(document.activeElement).toBe(second);
    expect(second).not.toHaveAttribute("data-ring");
    raf.mockRestore();
  });

  it("lands on the section's head when its last row goes and the section stays", async () => {
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => { cb(0); return 0; });
    render(<WhatsNew feed={feed([view(1)])} now={NOW} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(d.aria(titleOf(1))) })); });
    expect(document.activeElement?.id).toBe("home-whats-new");
    // The head takes focus plainly: no forced ring after a pointer press.
    expect(document.getElementById("home-whats-new")).not.toHaveAttribute("data-ring");
    raf.mockRestore();
  });

  it("brings the row back with the toast when the write fails", async () => {
    m.dismiss.mockResolvedValue({ ok: false, reason: "off" });
    render(<WhatsNew feed={feed([view(1)])} now={NOW} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(d.aria(titleOf(1))) })); });
    expect(screen.getByText(titleOf(1))).toBeInTheDocument();
    expect(screen.getByText(d.failed)).toBeInTheDocument();
  });
});

describe("the lead story", () => {
  it("leaves the slot at once on its ✕, under its own key", async () => {
    const lead = view(9, { key: "item:0f4b1c9e-1d2a-4c3b-8e5f-6a7b8c9d0e1f" });
    render(<LeadSlot lead={lead} now={NOW} />);
    expect(screen.getByText(titleOf(9))).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(d.aria(titleOf(9))) })); });
    expect(m.dismiss).toHaveBeenCalledWith(lead.key);
    expect(screen.queryByText(titleOf(9))).toBeNull();
    expect(capture).not.toHaveBeenCalled();
  });

  // C29: a release card's ✕ counts as a dismissal from Home once the hide is saved, and not when it is refused.
  const card = (id: string) => ({ oracleId: id, name: id, image: `${id}.jpg`, art: `${id}-art.jpg`, colorIdentity: ["U"] });
  const release = view(8, {
    key: "release:nau", kind: "release", href: "/release/nau", name: "Nauctis: The Sunken Realm", card: card("lotus"),
    release: { code: "nau", name: "Nauctis: The Sunken Realm", decks: 4, cards: [card("left"), card("lotus"), card("right")], fitDecks: 3 },
  });

  it("counts a release card's ✕ as release_dismissed from home once the write answers ok", async () => {
    render(<LeadSlot lead={release} now={NOW} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Hide/ })); });
    expect(m.dismiss).toHaveBeenCalledWith("release:nau");
    expect(capture).toHaveBeenCalledWith("release_dismissed", { from: "home" });
  });

  it("counts a release's What's new row ✕ the same way, and no other row's", async () => {
    render(<WhatsNew feed={feed([{ ...release, key: "release:nau" }, view(1)])} now={NOW} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(d.aria(titleOf(1))) })); });
    expect(capture).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getAllByRole("button", { name: /Hide/ })[0]); });
    expect(m.dismiss).toHaveBeenCalledWith("release:nau");
    expect(capture).toHaveBeenCalledWith("release_dismissed", { from: "home" });
  });

  it("sends nothing when the release card's hide is refused, and the card comes back", async () => {
    m.dismiss.mockResolvedValue({ ok: false, reason: "off" });
    const { container } = render(<LeadSlot lead={release} now={NOW} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Hide/ })); });
    expect(capture).not.toHaveBeenCalled();
    expect(container.querySelector("[data-lead-story='release']")).not.toBeNull();
  });
});

describe("a rolled trade match (Cart on your wishlist Q1)", () => {
  const colin = { publicId: "p1", displayName: named("Colin") };
  const rolled = (o: Partial<FeedView> = {}) =>
    view(5, { key: "item:m3", kind: "trade-match", friend: colin, href: "/friends/p1/spares", name: null, rollup: { keys: ["item:m3", "item:m2", "item:m1"], cards: [] }, ...o });
  const title = feedCopy.home.title.tradeMatchRolled(colin.displayName, 3);

  it("its ✕ dismisses every match it stands for in one write, and the row and the count go at once", async () => {
    render(<WhatsNew feed={feed([rolled(), view(1)])} now={NOW} />);
    expect(screen.getByText(feedCopy.home.newCount(2), { exact: false })).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(d.aria(title)) })); });
    expect(m.clear).toHaveBeenCalledWith(["item:m3", "item:m2", "item:m1"]);
    expect(m.dismiss).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: plain(d.aria(title)) })).toBeNull();
    expect(screen.getByText(feedCopy.home.newCount(1), { exact: false })).toBeInTheDocument();
  });

  it("writes a day of more matches than one write takes in slices, all of them", async () => {
    const keys = Array.from({ length: 250 }, (_, i) => `item:m${i}`);
    const big = rolled({ key: keys[0], rollup: { keys, cards: [] } });
    render(<WhatsNew feed={feed([big])} now={NOW} />);
    const name = plain(d.aria(feedCopy.home.title.tradeMatchRolled(colin.displayName, 250)));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name })); });
    expect(m.clear.mock.calls.map(([s]) => s.length)).toEqual([200, 50]);
    expect(m.clear.mock.calls.flatMap(([s]) => s)).toEqual(keys);
  });

  it("comes back with the toast when that write fails", async () => {
    m.clear.mockResolvedValue({ ok: false, reason: "off" });
    render(<WhatsNew feed={feed([rolled()])} now={NOW} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(d.aria(title)) })); });
    expect(screen.getByRole("button", { name: plain(d.aria(title)) })).toBeInTheDocument();
    expect(screen.getByText(d.failed)).toBeInTheDocument();
  });

  it("as the lead, its ✕ writes every member too", async () => {
    render(<LeadSlot lead={rolled()} now={NOW} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(d.aria(title)) })); });
    expect(m.clear).toHaveBeenCalledWith(["item:m3", "item:m2", "item:m1"]);
  });

  it("Clear all writes every member of a rolled row and counts rows in its toast", async () => {
    render(<WhatsNew feed={feed([rolled(), view(1)])} now={NOW} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: feedCopy.home.clearAll.aria })); });
    expect(m.clear).toHaveBeenCalledWith(["item:m3", "item:m2", "item:m1", "set:s1"]);
    expect(screen.getByText(feedCopy.home.clearAll.cleared(2))).toBeInTheDocument();
  });
});

describe("where focus goes (Copilot round 1, #2285)", () => {
  const scope = (html: string) => {
    document.body.innerHTML = `<section data-dismiss-scope>${html}</section>`;
    return [...document.querySelectorAll<HTMLButtonElement>("[data-feed-dismiss]")];
  };
  afterEach(() => { document.body.innerHTML = ""; });

  it("crosses from Today's last row into Earlier's first", () => {
    const [, last, first] = scope(`<ul><li><button data-feed-dismiss></button></li><li><button data-feed-dismiss></button></li></ul>
      <ul><li><button data-feed-dismiss></button></li></ul>`);
    expect(nextDismiss(last)).toBe(first);
  });

  it("passes over a ✕ disabled while an answer is out, and goes back when nothing follows", () => {
    const [a, b, c] = scope(`<ul><li><button data-feed-dismiss></button></li><li><button data-feed-dismiss></button></li>
      <li><button data-feed-dismiss disabled></button></li></ul>`);
    expect(nextDismiss(a)).toBe(b);
    expect(nextDismiss(b)).toBe(a);
    expect(nextDismiss(c)).toBe(b);
  });

  it("finds nothing outside a scope, or with no other ✕ in it", () => {
    const [only] = scope(`<button data-feed-dismiss></button>`);
    expect(nextDismiss(only)).toBeNull();
    document.body.innerHTML = `<button data-feed-dismiss></button>`;
    expect(nextDismiss(document.querySelector<HTMLElement>("button")!)).toBeNull();
  });
});

describe("the lead and the count (Copilot round 1, #2285)", () => {
  it("takes an unseen lead off What's new's count with the story, and puts it back when the write fails", async () => {
    const lead = view(9, { key: "item:0f4b1c9e-1d2a-4c3b-8e5f-6a7b8c9d0e1f" });
    const both = () => (
      <HeldLeadProvider>
        <LeadSlot lead={lead} now={NOW} />
        <WhatsNew feed={feed([view(1)], lead)} now={NOW} />
      </HeldLeadProvider>
    );
    const { unmount } = render(both());
    expect(screen.getByText(feedCopy.home.newCount(2), { exact: false })).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(d.aria(titleOf(9))) })); });
    expect(screen.getByText(feedCopy.home.newCount(1), { exact: false })).toBeInTheDocument();
    unmount();

    m.dismiss.mockResolvedValue({ ok: false, reason: "off" });
    render(both());
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: plain(d.aria(titleOf(9))) })); });
    expect(screen.getByText(titleOf(9))).toBeInTheDocument();
    expect(screen.getByText(feedCopy.home.newCount(2), { exact: false })).toBeInTheDocument();
  });
});

const ca = feedCopy.home.clearAll;
const LEAD = "item:0f4b1c9e-1d2a-4c3b-8e5f-6a7b8c9d0e1f";
const clearBtn = () => screen.queryByRole("button", { name: ca.aria });

describe("the clear-all control", () => {
  it("shows from two items, the lead counted, and not for one", () => {
    const one = render(<WhatsNew feed={feed([view(1)])} now={NOW} />);
    expect(clearBtn()).toBeNull();
    one.unmount();
    const two = render(<HeldLeadProvider><WhatsNew feed={feed([view(1)], view(9, { key: LEAD }))} now={NOW} /></HeldLeadProvider>);
    expect(clearBtn()).not.toBeNull();
    two.unmount();
    render(<WhatsNew feed={feed([view(1), view(2)])} now={NOW} />);
    expect(clearBtn()).not.toBeNull();
  });
  it("hides every row at once, writes every key (rows, drops and the rows under Show all) lead first, and offers Undo", async () => {
    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => { cb(0); return 0; });
    const rows = [1, 2, 3, 4, 5, 6, 7].map((n) => view(n));
    render(<HeldLeadProvider><LeadSlot lead={view(9, { key: LEAD })} now={NOW} /><WhatsNew feed={feed(rows, view(9, { key: LEAD }))} now={NOW} /></HeldLeadProvider>);
    await act(async () => { fireEvent.click(clearBtn()!); });
    expect(m.clear).toHaveBeenCalledWith([LEAD, ...rows.map((r) => r.key)]);
    expect(screen.queryByText(titleOf(1))).toBeNull();
    expect(screen.queryByText(titleOf(9))).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(ca.cleared(8));
    expect(document.activeElement?.id).toBe("home-whats-new");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: ca.undo })); });
    expect(m.restore).toHaveBeenCalledWith([LEAD, ...rows.map((r) => r.key)]);
    expect(screen.getByText(titleOf(1))).toBeInTheDocument();
    expect(screen.getByText(titleOf(9))).toBeInTheDocument();
    raf.mockRestore();
  });
  it("skips a held lead (an answer out or a receipt) and counts only what it cleared", async () => {
    const Hold = () => {
      const held = useHeldLead();
      useEffect(() => held?.setKey("item:held"), []); // eslint-disable-line react-hooks/exhaustive-deps
      return null;
    };
    render(<HeldLeadProvider><Hold /><WhatsNew feed={feed([view(1), view(2)], view(9, { key: LEAD }))} now={NOW} /></HeldLeadProvider>);
    await act(async () => { fireEvent.click(clearBtn()!); });
    // The slot holds, so What's new's list carries the displaced server lead among its rows (`displaceLead`): three rows, no lead slot.
    expect(m.clear).toHaveBeenCalledTimes(1);
    const keys = m.clear.mock.calls[0][0] as string[];
    expect(keys).toContain(LEAD);
    expect(screen.getByRole("status")).toHaveTextContent(ca.cleared(3));
  });
  it("lifts on Undo only the keys the clear newly wrote, so an item dismissed elsewhere meanwhile stays dismissed", async () => {
    const rows = [1, 2, 3].map((n) => view(n));
    m.clear.mockResolvedValue({ ok: true, cleared: [rows[1].key, rows[2].key] });
    render(<WhatsNew feed={feed(rows)} now={NOW} />);
    await act(async () => { fireEvent.click(clearBtn()!); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: ca.undo })); });
    expect(m.restore).toHaveBeenCalledWith([rows[1].key, rows[2].key]);
  });
  it("leaves the lead out when the slot holds that very story, and counts only the rows", async () => {
    const Hold = () => {
      const held = useHeldLead();
      useEffect(() => held?.setKey(LEAD), []); // eslint-disable-line react-hooks/exhaustive-deps
      return null;
    };
    render(<HeldLeadProvider><Hold /><WhatsNew feed={feed([view(1), view(2)], view(9, { key: LEAD }))} now={NOW} /></HeldLeadProvider>);
    await act(async () => { fireEvent.click(clearBtn()!); });
    expect(m.clear).toHaveBeenCalledTimes(1);
    const keys = m.clear.mock.calls[0][0] as string[];
    expect(keys).not.toContain(LEAD);
    expect(screen.getByRole("status")).toHaveTextContent(ca.cleared(2));
  });
  it("brings everything back, with the alert and no Undo, when the write fails", async () => {
    m.clear.mockResolvedValue({ ok: false, reason: "off" });
    render(<WhatsNew feed={feed([view(1), view(2)])} now={NOW} />);
    await act(async () => { fireEvent.click(clearBtn()!); });
    expect(screen.getByText(titleOf(1))).toBeInTheDocument();
    expect(screen.getByText(titleOf(2))).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(ca.failed);
    expect(screen.queryByRole("button", { name: ca.undo })).toBeNull();
  });
});

describe("the waiting list", () => {
  const NOW_D = new Date(NOW);
  const trade: WaitingRow = {
    key: "item:aaaaaaaa-1d2a-4c3b-8e5f-6a7b8c9d0e1f", kind: "trade-match", createdAt: new Date(NOW_D.getTime() - 3_600_000), unseen: true,
    card: { oracleId: "ghalta", name: "Fixture Card", imageUri: null },
    friend: { publicId: "pub-colin", displayName: named("Colin"), commander: null }, pods: [named("Thursday pod")], askable: false,
  };
  const ask = {
    key: "bbbbbbbb-1d2a-4c3b-8e5f-6a7b8c9d0e1f", kind: "spare-request", createdAt: new Date(NOW_D.getTime() - 7_200_000), unseen: true,
    ask: {
      id: "bbbbbbbb-1d2a-4c3b-8e5f-6a7b8c9d0e1f", card: { oracleId: "sol", name: "Sol Ring", imageUri: null },
      asker: { publicId: "pub-ana", displayName: named("Ana"), commander: null }, spare: 2, copies: 1, deckName: null, daysLeft: 13, createdAt: new Date(NOW_D.getTime() - 7_200_000),
    },
  } as unknown as WaitingRow;

  it("hides a trade match under its feed key and an ask under ask:<request id>, the head counting what is left", async () => {
    render(<WaitingOnYou rows={[ask, trade]} now={NOW_D} />);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(`◆${bandName(w.head(2))}`);
    const rows = screen.getAllByTestId("waiting-row");
    await act(async () => { fireEvent.click(within(rows[1]).getByRole("button", { name: /^Hide/ })); });
    expect(m.dismiss).toHaveBeenCalledWith(trade.key);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(`◆${bandName(w.head(1))}`);
    await act(async () => { fireEvent.click(within(screen.getAllByTestId("waiting-row")[0]).getByRole("button", { name: /^Hide/ })); });
    expect(m.dismiss).toHaveBeenLastCalledWith("ask:bbbbbbbb-1d2a-4c3b-8e5f-6a7b8c9d0e1f");
    expect(screen.queryAllByTestId("waiting-row")).toHaveLength(0);
  });

  it("ends each row's action line with its ✕, after the presses, with no reserve on the text column", () => {
    render(<WaitingOnYou rows={[ask, trade]} now={NOW_D} />);
    for (const title of [plain(feedCopy.home.title.spareRequest(named("Ana"), "Sol Ring")), plain(w.tradeTitle(named("Colin"), "Fixture Card"))]) {
      expect(screen.getByText(title).parentElement!.className).not.toMatch(/pr-\[/);
    }
    const [askRow, tradeRow] = screen.getAllByTestId("waiting-row");
    expect(within(askRow).getByRole("button", { name: /^Hide/ }).previousElementSibling!.getAttribute("data-testid")).toBe("spare-answer");
    const tradeX = within(tradeRow).getAllByRole("button", { name: /^Hide/ });
    expect(tradeX).toHaveLength(1);
    expect(tradeX[0].previousElementSibling!.textContent).toContain("Colin");
  });
});

describe("the sheet's kind chips", () => {
  it("read another kind from its first row, and keep the place while the kind holds", () => {
    const drop = view(2, { key: "drop:a", kind: "price-drop", name: "Sol Ring", drop: { fromCents: 900, toCents: 500, printing: null } });
    render(<FeedSheet items={[view(1), drop]} now={NOW} zone={null} unseen={0} onDismiss={vi.fn()} onClear={vi.fn()} onClose={vi.fn()} />);
    const body = document.querySelector<HTMLElement>("[data-feed-sheet-body]")!;
    const chips = () => Array.from(document.querySelectorAll<HTMLElement>("[data-feed-chip]"));
    body.scrollTop = 300;
    fireEvent.click(chips()[0]);
    expect(body.scrollTop).toBe(300);
    fireEvent.click(chips()[1]);
    expect(body.scrollTop).toBe(0);
  });
});
