// Home, direction B (menu and Home PR 6): every Home state the feed draws, and the boundary at the mount. With no
// `feed` the Dashboard is Home as shipped: Ready to build, no lead and no What's new.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => "/" }));
vi.mock("../../app/friends/actions", () => ({ createInviteAction: vi.fn() }));
vi.mock("../social/use-invite-watch", () => ({ useInviteWatch: vi.fn() }));
vi.mock("../../app/settings/feed-actions", () => ({ saveFeedKinds: vi.fn() }));
const spare = vi.hoisted(() => ({ answerSpareAction: vi.fn() }));
vi.mock("../../app/friends/spare-actions", () => spare);
vi.mock("../cards/card-detail-provider", async () => (await import("../../test/card-detail-mock")).withSplitHooks({
  CardDetailProvider: ({ children }: { children: React.ReactNode }) => <div data-card-detail-provider>{children}</div>,
  useCardDetailIfAny: () => null,
}));
vi.mock("../push/push-landing", () => ({ PushLanding: () => <i data-push-landing /> }));
import { Dashboard } from "./dashboard";
import type { FeedView, HomeFeed } from "../../lib/feed/home";
import type { CommanderListItem } from "../../lib/recs/recommend";
import { named } from "../../lib/person-name/mint";
import { TO_BUY_STATUS } from "../../lib/decks/status";

const NOW = "2026-10-22T12:00:00.000Z";
const READY = {
  shown: [{ oracleId: "o1", slug: "atraxa", name: "Atraxa, Praetors' Voice", colorIdentity: ["W"], imageUri: null, score: 74, measurableTotal: 100, colorPoolSize: 92 } as unknown as CommanderListItem],
  moreCount: 0,
  floor: null,
};
const BASE = {
  stats: { totalCards: 1284, uniqueCards: 900 },
  lastUpdated: new Date("2026-10-20T00:00:00Z"),
  ready: READY,
  inUse: new Map(),
  decks: [],
  commitments: { inUse: 312, overCommitted: 3 },
  shopping: { byDeck: new Map(), total: { copies: 18, cents: 9480, pricedCopies: 18 } },
  friends: {
    you: { displayName: "Hugh", commander: null },
    friends: [{ publicId: "p1", displayName: named("Colin"), commander: { oracleId: "x", name: "X", artCropUri: "colin.jpg" } }],
    links: [],
    invites: null,
  },
  now: NOW,
};

const view = (n: number, o: Partial<FeedView> = {}): FeedView => ({
  key: `k${n}`, kind: "new-set", at: new Date(Date.parse(NOW) - (n + 1) * 3_600_000).toISOString(), unseen: false,
  card: null, friend: null, href: `/collection/sets/s${n}`, opens: null, outbound: null, name: `Set ${n}`, setSize: null, owned: null, drop: null, combo: null, answer: null, askable: false, ...o,
});
const LEAD = view(0, {
  kind: "trade-match", unseen: true, key: "lead", name: null, href: "/friends/p1",
  card: { oracleId: "g", name: "Fixture card", image: "g.jpg", art: "g-art.jpg", colorIdentity: ["G"] }, friend: { publicId: "p1", displayName: named("Colin") },
});
const chosen = (items: FeedView[], o: Partial<Extract<HomeFeed, { chosen: true }>> = {}): HomeFeed => ({ chosen: true, on: ["new-set", "trade-match"], items, unseen: 0, lead: null, ...o });

const readyToBuild = () => screen.queryByText("92 of your cards fit");

describe("Home with the feed switch off: the boundary at the mount", () => {
  it("is Home as shipped: Ready to build, no lead, no What's new, no card-detail provider", () => {
    const { container } = render(<Dashboard {...BASE} />);
    expect(readyToBuild()).toBeInTheDocument();
    expect(container.querySelector("[data-lead-story]")).toBeNull();
    expect(container.querySelector("[data-whats-new]")).toBeNull();
    expect(container.querySelector("[data-card-detail-provider]")).toBeNull();
  });

  it("is the same with feed={null}, the page's value while the switch is off", () => {
    const { container } = render(<Dashboard {...BASE} feed={null} />);
    expect(readyToBuild()).toBeInTheDocument();
    expect(container.querySelector("[data-whats-new]")).toBeNull();
  });
});

describe("Home, direction B", () => {
  it("a normal day: the lead story on top with the friend's face, then What's new without the lead; Ready to build leaves", () => {
    const { container } = render(<Dashboard {...BASE} feed={chosen([view(1, { unseen: true }), view(2)], { lead: LEAD, unseen: 2 })} />);
    expect(readyToBuild()).toBeNull();
    const lead = container.querySelector("[data-lead-story=trade-match]")!;
    // The About capture finds the lead by this attribute (about-locators.mjs).
    expect(lead).toHaveAttribute("data-feed-lead");
    expect(lead).toHaveTextContent("Colin has a spare Fixture card");
    expect(lead.querySelector("[data-lead-face] [data-face=art]")).not.toBeNull();
    expect(lead.querySelector('[data-commander-thumb="lead"]')).not.toBeNull();
    expect(screen.getByRole("link", { name: "See Colin’s spares" })).toHaveAttribute("href", "/friends/p1");
    const list = container.querySelector("[data-whats-new=items]")!;
    expect(list.querySelectorAll("[data-feed-item]")).toHaveLength(2);
    expect(list).not.toHaveTextContent("Fixture card");
    expect(screen.getByText("· 2 new")).toBeInTheDocument();
    // The lead heads the main column, before the resume slot and What's new.
    const order = [...container.querySelectorAll("[data-lead-story], [data-whats-new]")].map((e) => e.hasAttribute("data-lead-story"));
    expect(order).toEqual([true, false]);
  });

  it("orders the phone's blocks: What's new under the lead, the decks, Friends, Commitments", () => {
    const { container } = render(<Dashboard {...BASE} feed={chosen([view(1)])} />);
    const ordered = (el: Element) => el.closest('[class^="order-"], [class*=" order-"]');
    const orderOf = (el: Element | null) => Number(/(?:^|\s)order-(\d)/.exec(el?.className ?? "")?.[1]);
    const whatsNew = container.querySelector("[data-whats-new]");
    const friends = ordered(container.querySelector("#home-friends-head")!);
    const commitments = ordered(screen.getByText("Commitments"));
    expect(orderOf(ordered(whatsNew!))).toBe(1);
    expect(orderOf(friends)).toBe(4);
    expect(orderOf(commitments)).toBe(5);
  });

  // Quiet Home (tool-discovery addendum R1): fewer than two heading cards (each open table, any game to log, the lead)
  // and What's new sits in the main column under the resume block, in wide rows; two or more and it tops the rail.
  const resumable = {
    id: "d1", name: "Atraxa", createdAt: new Date("2026-09-01T00:00:00Z"), commanderName: "Atraxa, Praetors' Voice",
    commanderColorIdentity: ["W", "U", "B", "G"], commanderImageUri: null, commanderArtCropUri: null, partnerName: null,
    partnerColorIdentity: null, folderId: null, folderName: null, built: 99, ownedCount: 96, toBuyCount: 3, unresolvedCount: 0,
    pendingChanges: 0, versionNumber: null, statusPill: TO_BUY_STATUS, bracket: null, lastPlayedAt: null,
    lastEditedAt: new Date("2026-09-01T00:00:00Z"), lastCommittedAt: null, inUseElsewhere: 0, proxiedCount: 0,
  } as unknown as (typeof BASE)["decks"][number];
  const seat = (displayName: string, you = false) => ({ displayName: you ? displayName : named(displayName), you, commander: null });
  const table = (id: string) => ({
    tableId: id, podId: "p1", podName: named("Thursday night"), closesAt: new Date("2026-10-23T11:00:00Z"), setByYou: false,
    setterName: named("Colin"), yourDeck: "Ghalta Stompy", seats: [seat("Hugh", true), seat("Colin")],
  });
  const orderOf = (el: Element | null) => Number(/(?:^|\s)order-(\d)/.exec(el?.closest('[class^="order-"], [class*=" order-"]')?.className ?? "")?.[1]);
  const inRail = (el: Element) => el.closest("[class*='min-[1180px]:w-[316px]']") !== null;
  const rail = (container: HTMLElement) => container.querySelector("[class*='min-[1180px]:w-[316px]']");
  const rowsWide = (whatsNew: Element) => {
    const rows = [...whatsNew.querySelectorAll("[data-feed-item]")];
    return rows.length > 0 && rows.every((r) => !r.className.includes("max-[1179px]") && r.className.includes("md:grid-cols-[46px_minmax(0,1fr)_auto]"));
  };

  it("a busy Home (a table and the lead): What's new tops the rail in compact rows, and sits under the lead below 1180 (G16)", () => {
    const { container } = render(<Dashboard {...BASE} decks={[resumable]} tables={[table("t1")]} feed={chosen([view(1)], { lead: LEAD, unseen: 1 })} />);
    const whatsNew = container.querySelector("[data-whats-new]")!;
    const resume = screen.getByRole("heading", { name: /^Pick up where you left off/ });
    expect(container.querySelector("[data-lead-story]")).not.toBeNull();
    expect(orderOf(whatsNew)).toBeLessThan(orderOf(resume));
    expect(inRail(whatsNew)).toBe(true);
    expect(rowsWide(whatsNew)).toBe(false);
  });

  it("a busy Home of two tables and no lead is busy too: each open table counts", () => {
    const { container } = render(<Dashboard {...BASE} tables={[table("t1"), table("t2")]} feed={chosen([view(1)])} />);
    expect(inRail(container.querySelector("[data-whats-new]")!)).toBe(true);
  });

  it("a quiet Home (no table, no game to log, no lead): What's new follows the resume block in the main column, in wide rows", () => {
    const { container } = render(<Dashboard {...BASE} decks={[resumable]} feed={chosen([view(1)])} />);
    const whatsNew = container.querySelector("[data-whats-new]")!;
    const resume = screen.getByRole("heading", { name: /^Pick up where you left off/ });
    expect(container.querySelectorAll("[data-whats-new]")).toHaveLength(1);
    expect(inRail(whatsNew)).toBe(false);
    expect(resume.compareDocumentPosition(whatsNew) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Below 1180 it keeps its place above the decks (order 1 before the resume block's 2).
    expect(orderOf(whatsNew)).toBeLessThan(orderOf(resume));
    expect(rowsWide(whatsNew)).toBe(true);
    // The rail still draws for Commitments and Friends.
    expect(rail(container)).not.toBeNull();
  });

  it("one heading card is still quiet: the lead alone, or one table alone", () => {
    const lead = render(<Dashboard {...BASE} feed={chosen([view(1)], { lead: LEAD, unseen: 1 })} />);
    expect(inRail(lead.container.querySelector("[data-whats-new]")!)).toBe(false);
    lead.unmount();
    const one = render(<Dashboard {...BASE} tables={[table("t1")]} feed={chosen([view(1)])} />);
    expect(inRail(one.container.querySelector("[data-whats-new]")!)).toBe(false);
  });

  const logGame = (ms: number) => ({
    gameMs: ms, startedAt: new Date(ms), deckId: "d1", deckName: "Ghalta Stompy", result: { kind: "you" as const },
    seats: [{ name: "Hugh", you: true, place: 1, artCropUri: null }], loggedAt: null, until: new Date("2026-10-30T00:00:00Z"),
    tableId: "t9", podName: named("Thursday night"),
  });

  it("a game to log counts once, however many: alone it is quiet, beside a table it is busy", () => {
    const one = render(<Dashboard {...BASE} logGames={[logGame(1), logGame(2), logGame(3)]} feed={chosen([view(1)])} />);
    expect(inRail(one.container.querySelector("[data-whats-new]")!)).toBe(false);
    one.unmount();
    const busy = render(<Dashboard {...BASE} logGames={[logGame(1)]} tables={[table("t1")]} feed={chosen([view(1)])} />);
    expect(inRail(busy.container.querySelector("[data-whats-new]")!)).toBe(true);
  });

  it("a quiet Home with no Commitments and no Friends draws no rail at all", () => {
    const { container } = render(<Dashboard {...BASE} commitments={null} friends={undefined} feed={chosen([view(1)])} />);
    expect(container.querySelector("[data-whats-new]")).not.toBeNull();
    expect(rail(container)).toBeNull();
  });

  it("a busy feed: five shown and Show all N", () => {
    render(<Dashboard {...BASE} feed={chosen(Array.from({ length: 9 }, (_, i) => view(i + 1)), { lead: LEAD, unseen: 1 })} />);
    expect(screen.getByRole("button", { name: "Show all 9" })).toBeInTheDocument();
  });

  it("empty with kinds on: no lead, the quiet line teasing the kinds on", () => {
    const { container } = render(<Dashboard {...BASE} feed={chosen([])} />);
    expect(container.querySelector("[data-lead-story]")).toBeNull();
    expect(container.querySelector("[data-whats-new=quiet]")).toHaveTextContent("We’ll tell you here when a friend has a spare you want or a new set comes out.");
  });

  it("nothing in the window, never chosen: no lead, the quiet line, then the offer line (small items 5)", () => {
    const { container } = render(<Dashboard {...BASE} feed={{ chosen: false, offer: ["new-set", "combo"], on: ["spare-request"] }} />);
    expect(container.querySelector("[data-lead-story]")).toBeNull();
    expect(container.querySelector("[data-whats-new=quiet]")).toHaveTextContent("We’ll tell you here when a friend asks for your spare.");
    expect(container.querySelector("[data-whats-new=quiet] [data-feed-offer=closed]")).not.toBeNull();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });

  it("every kind off: no lead, the offer line alone", () => {
    const { container } = render(<Dashboard {...BASE} feed={{ chosen: false, offer: ["new-set", "combo"], on: [] }} />);
    expect(container.querySelector("[data-lead-story]")).toBeNull();
    expect(container.querySelector("[data-whats-new=offer] [data-feed-offer=closed]")).not.toBeNull();
    expect(container.querySelector("[data-feed-quiet]")).toBeNull();
  });
});

// Spare requests PR 3d, Copilot round 1: an answered spare request is held in the lead's place for the visit, and the
// action's redraw moves the server's lead on. That new lead has already left the list (`splitLead`), so What's new
// draws it as a row while the receipt holds the slot: never drawn nowhere, never marked seen unread.
describe("Home holding an answered spare request", () => {
  const ASK = view(0, {
    kind: "spare-request", unseen: true, key: "ask", name: null, href: null,
    card: { oracleId: "l", name: "Lathliss, Dragon Queen", image: null, art: null, colorIdentity: ["R"] },
    friend: { publicId: "p1", displayName: named("Colin") },
    ask: { id: "req-1", spare: 2, copies: 1, deckName: null, daysLeft: 13 },
  });
  const OTHER = view(2, { key: "set-2" });

  it("draws a lead the held receipt displaces as a What's new row, beside the receipt", async () => {
    spare.answerSpareAction.mockResolvedValue({ ok: true });
    const { container, rerender } = render(<Dashboard {...BASE} feed={chosen([OTHER], { lead: ASK, unseen: 2, on: ["spare-request", "trade-match", "new-set"] })} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /^Yes,/ })));
    // The redraw: the answered ask has left the feed, and the trade match is the server's lead now, out of the list.
    rerender(<Dashboard {...BASE} feed={chosen([OTHER], { lead: LEAD, unseen: 1 })} />);
    const lead = container.querySelector<HTMLElement>("[data-lead-story]")!;
    expect(lead.dataset.leadStory).toBe("spare-request");
    expect(within(lead).getByRole("heading", { level: 3 }).textContent).toBe("You’re giving Lathliss to Colin");
    const list = container.querySelector<HTMLElement>("[data-whats-new]")!;
    expect(list.querySelector('[data-feed-item="trade-match"]')).not.toBeNull();
    expect(within(list).getByText("Colin has a spare Fixture card")).toBeTruthy();
  });

  it("before any answer, the server's lead is the lead and is not repeated in the list", () => {
    const { container } = render(<Dashboard {...BASE} feed={chosen([OTHER], { lead: LEAD, unseen: 1 })} />);
    expect(container.querySelector<HTMLElement>("[data-lead-story]")!.dataset.leadStory).toBe("trade-match");
    expect(container.querySelector('[data-whats-new] [data-feed-item="trade-match"]')).toBeNull();
  });
});

describe("a push's landing on Home (push PR 5): the boundary at the mount", () => {
  it("mounts the landing inside the feed's card-detail provider when push is on", () => {
    const { container } = render(<Dashboard {...BASE} feed={chosen([view(1)])} pushVisit="v1" />);
    expect(container.querySelector("[data-card-detail-provider] [data-push-landing]")).not.toBeNull();
  });

  it("mounts nothing with push off, or with no feed", () => {
    expect(render(<Dashboard {...BASE} feed={chosen([view(1)])} />).container.querySelector("[data-push-landing]")).toBeNull();
    expect(render(<Dashboard {...BASE} feed={chosen([view(1)])} pushVisit={null} />).container.querySelector("[data-push-landing]")).toBeNull();
    expect(render(<Dashboard {...BASE} feed={null} pushVisit="v1" />).container.querySelector("[data-push-landing]")).toBeNull();
  });
});
