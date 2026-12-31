import { describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => "/" }));
vi.mock("../../app/friends/actions", () => ({ createInviteAction: vi.fn() }));
vi.mock("../social/use-invite-watch", () => ({ useInviteWatch: vi.fn() }));
import { Dashboard } from "./dashboard";
import { named } from "../../lib/person-name/mint";
import type { DeckListItem } from "../../lib/decks/read";
import { refreshCopy } from "../../lib/copy/refresh";
import { TO_BUY_STATUS } from "../../lib/decks/status";

// `inUse` is a Map and `ready` a slice rather than a list, because the sections
// that read them (tasks 15–17) take exactly what the loader assembled once.
const BASE = {
  stats: { totalCards: 1284, uniqueCards: 900 },
  lastUpdated: new Date("2026-09-05T00:00:00Z"),
  ready: { shown: [], moreCount: 0, floor: null },
  inUse: new Map(),
  decks: [],
  commitments: { inUse: 312, overCommitted: 3 },
  shopping: { byDeck: new Map(), total: { copies: 18, cents: 9480, pricedCopies: 18 } },
  now: "2026-09-07T12:00:00.000Z",
};

describe("Dashboard header", () => {
  it("greets without a name and prints both kicker figures", () => {
    render(<Dashboard {...BASE} />);
    expect(screen.getByRole("heading", { name: refreshCopy.home.greeting })).toBeInTheDocument();
    expect(screen.getByText("1,284 cards · read 2 days ago")).toBeInTheDocument();
  });

  it("still prints a kicker when the collection has never been dated", () => {
    render(<Dashboard {...BASE} lastUpdated={null} />);
    expect(screen.getByText(/1,284 cards/)).toBeInTheDocument();
  });

  it("sends Update collection to the replace flow", () => {
    render(<Dashboard {...BASE} />);
    expect(screen.getByRole("link", { name: refreshCopy.home.updateCollection })).toHaveAttribute(
      "href",
      "/collection/replace",
    );
  });
});

describe("Dashboard commitments", () => {
  it("draws the card's Shop all decks link to the cart", () => {
    render(<Dashboard {...BASE} />);
    expect(screen.getByRole("link", { name: refreshCopy.home.shopAllDecks })).toHaveAttribute("href", "/decks/shopping");
  });
});

const deck = (o: Partial<DeckListItem> = {}): DeckListItem => ({
  id: "d1",
  name: "Atraxa",
  createdAt: new Date("2026-09-01T00:00:00Z"),
  commanderName: "Atraxa, Praetors' Voice",
  commanderColorIdentity: ["W", "U", "B", "G"],
  commanderImageUri: null,
  commanderArtCropUri: null,
  partnerName: null,
  partnerColorIdentity: null,
  folderId: null,
  folderName: null,
  built: 99,
  ownedCount: 96,
  toBuyCount: 3,
  unresolvedCount: 0,
  pendingChanges: 0,
  versionNumber: null,
  statusPill: TO_BUY_STATUS,
  bracket: null,
  lastPlayedAt: null,
  lastEditedAt: new Date("2026-09-01T00:00:00Z"),
  lastCommittedAt: null,
  inUseElsewhere: 0,
  proxiedCount: 0,
  ...o,
});

describe("Dashboard body", () => {
  // `Your decks` is gone from both widths — heading, rows, count and footer
  // link. It was a second, worse /decks one tap from the real one, and the rail
  // and the tab bar both carry Decks.
  it("draws no deck rail", () => {
    const decks = [
      deck({ id: "a", name: "Alpha", lastPlayedAt: new Date("2026-09-01T00:00:00Z") }),
      deck({ id: "b", name: "Beta", lastPlayedAt: new Date("2026-09-05T00:00:00Z") }),
      deck({ id: "c", name: "Gamma" }),
    ];
    render(<Dashboard {...BASE} decks={decks} />);
    expect(screen.queryByText(/Your decks/)).toBeNull();
    // One link per deck, not two: the rail is not drawing them a second time.
    expect(screen.getAllByRole("link", { name: /Gamma/ })).toHaveLength(1);
  });

  // The count `Your decks · 3` used to carry now rides inside the control that
  // goes to /decks, so the number is a destination rather than a label.
  it("carries the deck total in the resume block's footer", () => {
    const decks = [1, 2, 3, 4, 5, 6].map((n) =>
      deck({
        id: `d${n}`,
        name: `Deck ${n}`,
        lastPlayedAt: null,
        lastEditedAt: new Date(`2026-09-0${n}T00:00:00Z`),
      }),
    );
    render(<Dashboard {...BASE} decks={decks} />);
    expect(screen.getByText("2 more decks")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All 6 decks" })).toHaveAttribute("href", "/decks");
  });

  // Four rows, because the resume block is the only route back into a deck now.
  it("draws four resume rows, most recently touched first", () => {
    const decks = [1, 2, 3, 4, 5].map((n) =>
      deck({
        id: `d${n}`,
        name: `Deck ${n}`,
        lastPlayedAt: null,
        lastEditedAt: new Date(`2026-09-0${n}T00:00:00Z`),
      }),
    );
    render(<Dashboard {...BASE} decks={decks} />);
    expect(screen.getByRole("link", { name: /Deck 5/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Deck 1/ })).toBeNull();
  });

  // The order is a claim, so each row prints its evidence — and the verb names
  // the act that won the sort rather than restating the block's heading.
  it("stamps each row with the act that touched it", () => {
    const decks = [
      deck({
        id: "a", name: "Edited", lastPlayedAt: null,
        lastEditedAt: new Date("2026-09-12T12:00:00Z"),
      }),
      deck({
        id: "b", name: "Played", lastPlayedAt: new Date("2026-09-11T12:00:00Z"),
        lastEditedAt: new Date("2026-01-01T00:00:00Z"),
      }),
    ];
    render(<Dashboard {...BASE} decks={decks} now="2026-09-13T12:00:00Z" />);
    // Exactly 24 hours is `yesterday`, not `1d ago` — the ladder reads hours
    // below a day, then yesterday, then days.
    expect(screen.getByText("edited yesterday")).toBeInTheDocument();
    expect(screen.getByText("played 2d ago")).toBeInTheDocument();
  });

  // The block says what its order means once, in a caption. Not a control: the
  // block has one order, and a dropdown would imply it is a list.
  it("captions the block with its order", () => {
    render(<Dashboard {...BASE} decks={[deck({ id: "a", name: "Alpha" })]} />);
    expect(screen.getByText(refreshCopy.home.resumeSortCaption)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /sort/i })).toBeNull();
  });

  it("leaves the Commitments card out when the availability read failed", () => {
    render(<Dashboard {...BASE} commitments={null} />);
    expect(screen.queryByText("Commitments")).toBeNull();
    // A card of three zeroes after a failed query is a lie, so nothing stands
    // in for it — not a zero, not a placeholder.
    expect(screen.queryByRole("link", { name: refreshCopy.home.reviewCommitments })).toBeNull();
  });

  it("draws the Commitments figures against the collection's own total", () => {
    render(<Dashboard {...BASE} />);
    expect(screen.getByText("312 of 1,284")).toBeInTheDocument();
    expect(screen.getByText("18 · $94.80")).toBeInTheDocument();
  });
});

// First-run R2 and Hugh's O1/O7 rulings, 2026-09-28: Home at a read collection and no decks.
describe("Dashboard at zero decks", () => {
  const filled = (el: HTMLElement) => el.className.includes("bg-[color:var(--fg)]");

  it("puts the ways in where the resume block would be", () => {
    render(<Dashboard {...BASE} decks={[]} />);
    expect(screen.getByRole("heading", { name: refreshCopy.zero.decksHeading })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: refreshCopy.zero.browseCommanders })).toHaveAttribute("href", "/commanders");
    expect(screen.getByRole("link", { name: refreshCopy.zero.importDeck })).toHaveAttribute("href", "/decks/import");
    expect(screen.queryByText(/Pick up where you left off/i)).toBeNull();
  });

  it("carries Help me choose's door in No decks yet, its switch retired (discovery R3 E1)", () => {
    const { rerender } = render(<Dashboard {...BASE} decks={[]} />);
    expect(screen.getByTestId("decks-zero-choose")).toHaveTextContent("Not sure what to build? Help me choose →");
    // Once a deck exists the section, and its door, are gone.
    rerender(<Dashboard {...BASE} decks={[deck()]} />);
    expect(screen.queryByTestId("decks-zero-choose")).toBeNull();
  });

  it("draws no buildable line on Home (Hugh's ruling; /decks states the count)", () => {
    render(<Dashboard {...BASE} decks={[]} />);
    expect(screen.queryByText(/commanders buildable from/)).toBeNull();
  });

  // Ready to build's cards carry a fill each (one per region); none are drawn here.
  it("makes Browse commanders the fill and draws the header's New deck as a ghost", () => {
    render(<Dashboard {...BASE} decks={[]} />);
    const fills = screen.getAllByRole("link").filter(filled);
    expect(fills.map((a) => a.textContent)).toEqual([refreshCopy.zero.browseCommanders]);
    expect(filled(screen.getByRole("link", { name: refreshCopy.home.newDeck }))).toBe(false);
  });

  it("gives New deck the fill back, and drops the section, once a deck exists", () => {
    render(<Dashboard {...BASE} decks={[deck()]} />);
    expect(filled(screen.getByRole("link", { name: refreshCopy.home.newDeck }))).toBe(true);
    expect(screen.queryByRole("heading", { name: refreshCopy.zero.decksHeading })).toBeNull();
  });
});

// Home with decks and no cards, with the no-collection entry on (S12). The page decides `noCards` from the line's
// switch and the cached figures; off, the dashboard is as shipped (every case above).
describe("Dashboard at zero cards with decks (no-collection entry S12)", () => {
  const ZERO = { ...BASE, stats: { totalCards: 0, uniqueCards: 0 }, lastUpdated: null, decks: [deck()] };

  it("counts the decks in the kicker, and makes Add your cards the header's one action", () => {
    render(<Dashboard {...ZERO} noCards />);
    expect(screen.getByText("0 cards · 1 deck")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: refreshCopy.home.addYourCards })).toHaveAttribute("href", "/collection");
    expect(screen.queryByRole("link", { name: refreshCopy.home.updateCollection })).toBeNull();
    expect(screen.queryByRole("link", { name: refreshCopy.home.newDeck })).toBeNull();
  });

  it("draws the lock's page line on desktop, and keeps the resume row that reaches the decks", () => {
    const { container } = render(<Dashboard {...ZERO} decks={[deck(), deck({ id: "d2", name: "Breya" })]} noCards />);
    expect(screen.getByText("0 cards · 2 decks")).toBeInTheDocument();
    const line = container.querySelector("[data-lock-page-line]")!;
    expect(line).toHaveTextContent(refreshCopy.firstRun.lock.pageLineOpen);
    expect(line.className.split(/\s+/)).toEqual(expect.arrayContaining(["hidden", "md:flex"]));
    expect(screen.queryByRole("heading", { name: refreshCopy.home.readyHeading })).toBeNull();
    expect(screen.getAllByRole("link", { name: /Atraxa/ }).length).toBeGreaterThan(0);
  });

  it("is the shipped header without the flag, at zero cards too", () => {
    const { container } = render(<Dashboard {...ZERO} />);
    expect(screen.getByRole("link", { name: refreshCopy.home.updateCollection })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: refreshCopy.home.addYourCards })).toBeNull();
    expect(container.querySelector("[data-lock-page-line]")).toBeNull();
  });
});

describe("Friends on Home", () => {
  const FRIENDS = {
    you: { displayName: "Hugh", commander: null },
    friends: [{ publicId: "p1", displayName: named("Colin"), commander: null }],
    links: [],
  };
  const section = () => screen.getByRole("region", { name: "Friends · 1" });

  it("is absent, with no space kept, when the page hands no friends (a failed read)", () => {
    render(<Dashboard {...BASE} friends={null} />);
    expect(screen.queryByRole("region", { name: /^Friends/ })).toBeNull();
  });

  it("is drawn once, under Commitments in the right column, and placed second below 1180 by order (G8)", () => {
    render(<Dashboard {...BASE} friends={FRIENDS} />);
    expect(screen.getAllByRole("region", { name: /^Friends/ })).toHaveLength(1);
    expect(section().className).toMatch(/(^| )order-1( |$)/);
    expect(section().className).toMatch(/min-\[1180px\]:order-none/);
    // The column, and Commitments in it, before Friends in the DOM.
    const column = section().parentElement!;
    expect(column.textContent?.indexOf("Commitments")).toBeLessThan(column.textContent!.indexOf("Friends"));
    expect(column.className).toMatch(/(^| )contents( |$)/);
  });

  it("keeps the right column for Friends alone when Commitments is absent (G7)", () => {
    render(<Dashboard {...BASE} commitments={null} friends={FRIENDS} />);
    expect(screen.queryByText("Commitments")).toBeNull();
    expect(section().parentElement!.className).toContain("min-[1180px]:w-[316px]");
    // Alone in the column, it sits at the column's top; under Commitments, 4px below the column's gap.
    expect(section().className).toMatch(/min-\[1180px\]:mt-0( |$)/);
  });

  it("puts 6px above the section on the phone, and 4px under Commitments from 1180", () => {
    render(<Dashboard {...BASE} friends={FRIENDS} />);
    expect(section().className).toMatch(/(^| )mt-\[6px\]( |$)/);
    expect(section().className).toMatch(/min-\[1180px\]:mt-\[4px\]( |$)/);
  });
});


// Rule 0's cards lead Home (revisions item 4): under the page head, above the strips and the lead, and gone from Friends.
describe("Dashboard, Rule 0's table cards", () => {
  const face = (displayName: string, you = false) => ({ displayName: you ? displayName : named(displayName), you, commander: null });
  const TABLE = {
    tableId: "t1",
    podId: "p1",
    podName: named("Thursday night"),
    closesAt: new Date("2026-09-08T11:00:00Z"),
    setByYou: false,
    setterName: named("Colin"),
    yourDeck: "Ghalta Stompy",
    seats: [face("Hugh", true), face("Colin")],
  };
  const FRIENDS = { you: { displayName: "Hugh", commander: null }, friends: [], links: [], invites: null };
  const before = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it("heads the body: after the page head, before the welcome and signature strips and the resume block", () => {
    const { container } = render(
      <Dashboard
        {...BASE}
        tables={[TABLE]}
        friends={FRIENDS}
        welcome={<div data-testid="welcome" />}
        signature={<div data-testid="signature" />}
      />,
    );
    const card = screen.getByTestId("home-table-card");
    expect(before(screen.getByRole("heading", { name: refreshCopy.home.greeting }), card)).toBe(true);
    for (const id of ["welcome", "signature"]) expect(before(card, screen.getByTestId(id))).toBe(true);
    // The credits, then the signature ask (Q10 A).
    expect(before(screen.getByTestId("welcome"), screen.getByTestId("signature"))).toBe(true);
    expect(before(card, container.querySelector("#home-friends-head")!)).toBe(true);
  });

  it("sits first inside the main column, level with the rail, drawn once, 10px apart", () => {
    const sooner = { ...TABLE, tableId: "t3" };
    const { container } = render(<Dashboard {...BASE} tables={[sooner, TABLE]} friends={FRIENDS} />);
    const wrap = container.querySelector("[data-home-tables]")!;
    const main = wrap.parentElement!;
    expect(main.firstElementChild).toBe(wrap);
    expect(container.querySelectorAll("[data-home-tables]")).toHaveLength(1);
    expect(main.parentElement!.contains(container.querySelector("#home-friends-head"))).toBe(true);
    expect(main.contains(container.querySelector("#home-friends-head"))).toBe(false);
    expect(wrap.className).toContain("gap-[10px]");
    expect(wrap.className).toContain("min-[1180px]:mb-[1px]");
  });

  it("is not drawn inside Friends any more", () => {
    const { container } = render(<Dashboard {...BASE} tables={[TABLE]} friends={FRIENDS} />);
    expect(container.querySelector("#home-friends-head")!.closest("section")!.querySelector("[data-testid=home-table-card]")).toBeNull();
    expect(screen.getAllByTestId("home-table-card")).toHaveLength(1);
  });

  it("draws nothing, wrapper and gap included, with no table", () => {
    const { container } = render(<Dashboard {...BASE} tables={[]} friends={FRIENDS} />);
    expect(screen.queryByTestId("home-table-card")).toBeNull();
    expect(container.querySelector("[data-home-tables]")).toBeNull();
    const { container: bare } = render(<Dashboard {...BASE} />);
    expect(bare.querySelector("[data-home-tables]")).toBeNull();
  });

  it("keeps Play a game under a friends table, which only its setter can close, and not under a pod's", () => {
    render(<Dashboard {...BASE} trackerMarker="m" tables={[{ ...TABLE, podId: null, podName: null }]} />);
    expect(before(screen.getByTestId("home-table-card"), screen.getByTestId("home-tracker-idle"))).toBe(true);
    cleanup();
    render(<Dashboard {...BASE} trackerMarker="m" tables={[TABLE]} />);
    expect(screen.queryByTestId("home-tracker-idle")).toBeNull();
  });

  it("stacks two tables in the order the loader gave them", () => {
    const sooner = { ...TABLE, tableId: "t3", podName: named("Monday"), closesAt: new Date("2026-09-08T09:00:00Z") };
    const later = { ...TABLE, tableId: "t2", podName: named("Friday"), closesAt: new Date("2026-09-09T11:00:00Z") };
    render(<Dashboard {...BASE} tables={[sooner, later]} />);
    const cards = screen.getAllByTestId("home-table-card");
    expect(cards.map((c) => c.querySelector("h3")?.textContent)).toEqual(["Monday", "Friday"]);
  });

  it("still draws with the friends read failed, and with no Commitments", () => {
    render(<Dashboard {...BASE} tables={[TABLE]} friends={null} commitments={null} />);
    expect(screen.getByTestId("home-table-card")).toBeInTheDocument();
  });
});
