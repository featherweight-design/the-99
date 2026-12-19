// The table page's body, rendered from the boards' fixtures (plan PR 3): every seat state of T1 to T10 (and D1 to
// D10, the same tree at 1300), the flag tags in words, no link on another player's seat (readiness gap 11), no
// other player's deck id anywhere (decision 5), and `Log this game` absent with games off (L3).
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav }));
vi.mock("../../app/friends/table/result-actions", () => ({ gameLoggedAction: vi.fn(async () => null) }));
vi.mock("../../app/friends/table/setup-actions", () => ({ loadTableSetupAction: vi.fn(), loadFriendsTableSeatsAction: vi.fn(), reseatTableAction: vi.fn(), closeTableAction: vi.fn() }));

import { ruleZeroCopy as copy } from "../../lib/copy/rule-zero";
import { TABLES, VIEWER_DECK_ID } from "../../lib/social/rule-zero-fixtures";
import type { TableView } from "../../lib/rule-zero/table-view";
import { closesWhen } from "../../lib/social/when";
import { TableBody } from "./table-body";
import { TableClosed } from "./table-closed";
import { driversSentence } from "./table-seat";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import { socialCopy } from "../../lib/copy/social";

const NOW = new Date("2026-10-16T21:40:00Z");
const draw = (view: TableView) =>
  render(<TableBody view={view} now={NOW} />);

const seatOf = (name: string) => screen.getByRole("article", { name: name === "You" ? copy.seat.label(null) as string : `${name}’s seat` });
const meta = () => screen.getByRole("heading", { level: 1 }).nextElementSibling as HTMLElement;
const headline = () => within(screen.getByTestId("read-card")).getByRole("heading", { level: 2 });

const NOW_FOR_SEATS = new Date("2026-10-16T20:00:00Z");

describe("Rule 0 table titles (collection refresh P2, board P2-Rule0)", () => {
  it("draws the live title at the page-title size, 22 then 28 from xl", () => {
    render(<TableBody view={TABLES.T5} now={NOW_FOR_SEATS} />);
    const cls = screen.getByRole("heading", { level: 1 }).className;
    expect(cls).toContain("text-[22px]");
    expect(cls).toContain("xl:text-[28px]");
    cleanup();
  });
  it("draws the closed title at the notice size, 21 then 24 from md", () => {
    render(<TableClosed closed={{ tableId: "table-1", viewerDeckId: VIEWER_DECK_ID, podName: named("Thursday night"), setBy: named("Colin"), how: { kind: "morning", at: NOW }, faces: [], loggedAt: null, games: [], viewerDeckName: "Deck", pastKept: false, endedAt: new Date("2026-11-20T11:00:00Z") }} />);
    const cls = screen.getByRole("heading", { level: 1 }).className;
    expect(cls).toContain("text-[21px]");
    expect(cls).toContain("md:text-[24px]");
    cleanup();
  });
});

describe("TableBody", () => {
  it("draws Seats for the setter alone (README §3)", () => {
    render(<TableBody view={TABLES.T5} now={NOW_FOR_SEATS} />);
    expect(screen.getByRole("button", { name: copy.page.seats })).toBeTruthy();
    cleanup();
    render(<TableBody view={{ ...TABLES.T5, setByYou: false }} now={NOW_FOR_SEATS} />);
    expect(screen.queryByRole("button", { name: copy.page.seats })).toBeNull();
  });

  it("T1: balanced, every seat in the read, no flag, the rail's band at the middle", () => {
    draw(TABLES.T1);
    expect(headline()).toHaveTextContent("Balanced: every deck reads Clash.");
    expect(screen.queryAllByTestId("flag-tag")).toHaveLength(0);
    expect(screen.getAllByTestId("table-seat").map((s) => s.dataset.state)).toEqual(["fresh", "fresh", "fresh", "fresh"]);
    expect(screen.getByTestId("read-band")).toHaveTextContent("TABLE");
    expect(screen.getAllByTestId("rail-face")).toHaveLength(4);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(copy.entry.row);
    // After hydration the close time is the reader's own zone's, so the expectation is too (`closesWhen`).
    const closes = closesWhen(TABLES.T1.closesAt, NOW);
    // The pod's name is bold and `open until` breaks to its own line on the phone: the meta line reads as one run.
    expect(meta()).toHaveTextContent(`Thursday night · set by Colin · 4 seated · open until ${closes}`);
  });

  it("T2: the high seat carries ▲ Above the table in words, its reason, and the headline in its ink", () => {
    draw(TABLES.T2);
    const colin = seatOf("Colin");
    expect(colin.dataset.flag).toBe("high");
    expect(within(colin).getByTestId("flag-tag")).toHaveTextContent(copy.seat.above);
    // Past High-Power's six game changers (Dec 14, 2026), so the reason is that count.
    expect(within(colin).getByTestId("seat-why")).toHaveTextContent("7 game changers, where High-Power allows 6.");
    // Each count names itself in text a screen reader reads, not in an aria-label on a generic span.
    const gcs = colin.querySelector("[data-finding='gameChangers']") as HTMLElement;
    expect(gcs).toHaveTextContent("7");
    expect(gcs).toHaveAttribute("data-driving");
    expect(gcs).not.toHaveAttribute("aria-label");
    expect(colin.querySelector("[data-finding='twoCardCombos']")).not.toHaveAttribute("data-driving");
    expect(headline()).toHaveTextContent("Colin’s Zimone Combo reads above the table.");
    expect(headline().querySelector("[data-ink='high']")).toHaveTextContent("above the table");
    expect(within(screen.getByTestId("read-card")).getByText(/sits at/)).toHaveTextContent(
      "The table sits at Clash; Zimone Combo reads Unlimited. Worth a word before you shuffle.",
    );
  });

  it("T3: the low seat carries ▼ Below the table and says counts can miss cards", () => {
    draw(TABLES.T3);
    const peter = seatOf("Peter");
    expect(within(peter).getByTestId("flag-tag")).toHaveTextContent(copy.seat.below);
    expect(within(peter).getByTestId("seat-why")).toHaveTextContent("Counts can miss cards");
    expect(headline()).toHaveTextContent("Peter’s Giada Angels reads below the table.");
  });

  it("T4: two outliers, each in its own words", () => {
    draw(TABLES.T4);
    expect(headline()).toHaveTextContent(copy.read.two);
    expect(screen.getAllByTestId("flag-tag").map((t) => t.textContent)).toEqual([copy.seat.above, copy.seat.below]);
  });

  it("T5: Split on both seats in words, no band on the rail", () => {
    draw(TABLES.T5);
    expect(screen.getAllByTestId("flag-tag").map((t) => t.textContent)).toEqual(["Split", "Split"]);
    expect(screen.queryByTestId("read-band")).toBeNull();
    expect(headline()).toHaveTextContent(copy.read.split);
    expect(meta()).toHaveTextContent(/· set by you · 2 seated/);
  });

  it("T6: the declared range and the undeclared one each say what they are measured from", () => {
    draw(TABLES.T6);
    expect(within(seatOf("Colin")).getByTestId("seat-range-line")).toHaveTextContent("declared High-Power · reads High-Power or Unlimited");
    expect(within(seatOf("Peter")).getByTestId("seat-range-line")).toHaveTextContent("not declared · measured from Battlecruiser");
    expect(within(seatOf("Colin")).getByTestId("seat-why")).toHaveTextContent("5 game changers, where Clash allows 3.");
    expect(screen.getAllByTestId("read-span")).toHaveLength(1);
  });

  it("T7: a drifted declaration keeps the range chip and its line", () => {
    draw(TABLES.T7);
    const colin = seatOf("Colin");
    expect(within(colin).getByTestId("bracket-chip")).toHaveAttribute("data-bracket", "4-5");
    expect(within(colin).getByTestId("seat-range-line")).toHaveTextContent("declared Exhibition, outside this reading · measured from High-Power");
  });

  it("T8: short of 100, over 100 and stale", () => {
    draw(TABLES.T8);
    expect(within(seatOf("Colin")).getByTestId("seat-stale")).toHaveTextContent(copy.seat.stale);
    const peter = seatOf("Peter");
    expect(peter.dataset.state).toBe("illegal");
    expect(within(peter).getByTestId("seat-wait")).toHaveTextContent("87 of 100 cards.");
    const max = seatOf("Max");
    expect(within(max).getByTestId("seat-wait")).toHaveTextContent("101 cards, over 100.");
    // The over-100 deck's old reading is not drawn.
    expect(within(max).queryByTestId("bracket-chip")).toBeNull();
    expect(within(max).queryByTestId("seat-facts")).toBeNull();
    expect(headline()).toHaveTextContent("2 seats aren’t in the read yet.");
  });

  it("T9: a legal deck with no reading draws Reading this deck", () => {
    draw(TABLES.T9);
    const peter = seatOf("Peter");
    expect(peter.dataset.state).toBe("unread");
    expect(within(peter).getByTestId("seat-wait")).toHaveTextContent(copy.seat.readingNow);
    // Pending K1: the busy edge is its loader, no spinner.
    expect(within(peter).getByTestId("seat-wait").querySelector("[data-busy-edge]")).not.toBeNull();
    expect(peter.querySelector(".animate-spin")).toBeNull();
    expect(headline()).toHaveTextContent("Reading Peter’s deck…");
  });

  it("T10: nothing to compare, no rail, and a waiting seat in initials", () => {
    draw(TABLES.T10);
    expect(headline()).toHaveTextContent(copy.read.nothing);
    expect(screen.queryByTestId("read-rail")).toBeNull();
    const max = seatOf("Max");
    expect(max.dataset.state).toBe("waiting");
    expect(within(max).getByTestId("seat-initials")).toHaveTextContent("MA");
    expect(within(max).getByTestId("seat-wait")).toHaveTextContent("Max picks their own deck on their phone.");
  });

  it("draws a hidden seat (ruling b) in initials with no deck and no state line", () => {
    const view: TableView = {
      ...TABLES.T10,
      podName: null,
      seats: TABLES.T10.seats.map((s) => (plain(s.displayName) === "Max" ? { ...s, displayName: named("MA"), deck: null, state: { kind: "hidden" } } : s)),
    };
    draw(view);
    const max = seatOf("MA");
    expect(max.dataset.state).toBe("hidden");
    expect(within(max).getByTestId("seat-initials")).toHaveTextContent("MA");
    expect(within(max).queryByTestId("seat-wait")).toBeNull();
    expect(within(max).queryByText(copy.seat.picking)).toBeNull();
    expect(within(max).queryByText(copy.seat.pickingSub)).toBeNull();
  });

  it("tags seats as the pod card does: YOU, owner, not a friend", () => {
    draw(TABLES.T1);
    expect(within(seatOf("You")).getByText("YOU")).toBeInTheDocument();
    expect(within(seatOf("Colin")).getByText("owner")).toBeInTheDocument();
    expect(within(seatOf("Max")).getByText(socialCopy.pods.notFriendTag)).toBeInTheDocument();
    expect(within(seatOf("Peter")).queryByText(socialCopy.pods.notFriendTag)).toBeNull();
  });

  it("draws the honesty line and the shipped provenance opener on every read", () => {
    for (const view of Object.values(TABLES)) {
      const { unmount } = draw(view);
      expect(screen.getByText(copy.read.honest)).toBeInTheDocument();
      expect(screen.getByTestId("provenance-opener")).toHaveTextContent(deckAnalysisCopy.provenance.toggle);
      const key = screen.getByRole("group", { name: copy.read.keyLabel });
      // The shared key in two columns that stay two from md: the read sits in a 392px column on desktop too.
      expect(key.className).toMatch(/grid grid-cols-2/);
      expect(key.className).not.toMatch(/md:flex/);
      expect(within(key).getAllByText(/./)).toHaveLength(5);
      unmount();
    }
  });

  it("puts no link on any seat that is not the viewer's, in any state", () => {
    for (const view of Object.values(TABLES)) {
      const { unmount } = draw(view);
      for (const seat of screen.getAllByTestId("table-seat")) {
        if (seat.dataset.you !== undefined) continue;
        expect(seat.querySelectorAll("a, [href]")).toHaveLength(0);
        expect(within(seat).queryAllByRole("link")).toHaveLength(0);
        expect(within(seat).queryAllByRole("button")).toHaveLength(0);
      }
      unmount();
    }
  });

  it("holds no deck id but the viewer's own, and no public id", () => {
    for (const view of Object.values(TABLES)) {
      const { container, unmount } = draw(view);
      const html = container.innerHTML;
      expect(html.match(/deck-[a-z-]+/g) ?? []).toEqual([VIEWER_DECK_ID]);
      expect(html).not.toContain("pub-");
      unmount();
    }
  });

  it("links Log this game to the viewer's seated deck's Games tab", () => {
    draw(TABLES.T1);
    expect(screen.getByRole("link", { name: copy.page.log })).toHaveAttribute(
      "href",
      `/decks/${VIEWER_DECK_ID}?tab=games&table=table-1`,
    );
  });

  it("keeps an unreadable reading out of the read without a spinner", () => {
    draw(TABLES.needsAnalysis);
    const peter = seatOf("Peter");
    expect(peter.dataset.state).toBe("needsAnalysis");
    expect(within(peter).getByTestId("seat-wait")).toHaveTextContent(
      "Needs a fresh analysis. Peter can analyze it again from the deck page. Until then this seat is left out of the read.",
    );
    expect(within(peter).queryByTestId("bracket-chip")).toBeNull();
    expect(peter.querySelector(".animate-spin")).toBeNull();
  });
});

describe("another reader's names are marked", () => {
  it("marks the pod, the setter, each seat's name, deck and aria-label, and the headline's names, and not the viewer's own", () => {
    draw(TABLES.T2);
    const metaMarks = Array.from(meta().querySelectorAll(".ph-no-capture")).map((e) => e.textContent);
    expect(metaMarks).toEqual(["Thursday night", " · set by Colin · 4 seated"]);
    for (const who of ["Colin", "Peter", "Max"]) {
      const seat = seatOf(who);
      expect(seat.className).toContain("ph-no-capture");
      expect(within(seat).getByTestId("seat-name").querySelector(".ph-no-capture")?.textContent).toBe(who);
    }
    expect(within(seatOf("Colin")).getByText("Zimone Combo").className).toContain("ph-no-capture");
    const you = seatOf("You");
    expect(you.className).not.toContain("ph-no-capture");
    expect(you.querySelector(".ph-no-capture")).toBeNull();
    expect(headline().querySelector(".ph-no-capture")?.textContent).toBe("Colin");
  });
});

describe("TableClosed", () => {
  it("says the table closed, why, and that logged games stay, with Back to Friends", () => {
    render(<TableClosed closed={{ tableId: "table-1", viewerDeckId: VIEWER_DECK_ID, podName: named("Thursday night"), setBy: named("Colin"), how: { kind: "morning", at: NOW }, faces: [{ name: "Hugh", artCropUri: null }, { name: named("Colin"), artCropUri: "https://cards.example/a.jpg" }], loggedAt: null, games: [], viewerDeckName: "Deck", pastKept: false, endedAt: new Date("2026-11-20T11:00:00Z") }} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(copy.expired.title);
    expect(screen.getByText(plain(copy.expired.body(named("Thursday night"), named("Colin"))))).toBeInTheDocument();
    expect(screen.getByText(plain(copy.expired.body(named("Thursday night"), named("Colin")))).className).toContain("ph-no-capture");
    expect(screen.getByRole("link", { name: copy.expired.back })).toHaveAttribute("href", "/friends");
  });

  it("opens the provenance sheet from the read without a card-detail ancestor", () => {
    draw(TABLES.T1);
    fireEvent.click(within(screen.getByTestId("read-card")).getByRole("button", { name: /How we make these decisions/ }));
    expect(screen.getByRole("dialog", { name: /How we make these decisions/ })).toBeInTheDocument();
  });

  it("claims no shared bracket when the read seats read differently", () => {
    draw(TABLES.mixed);
    expect(headline()).toHaveTextContent(copy.read.balancedMixed);
  });

  // Dec 14, 2026: brackets 1 to 3 each allow one extra-turn card, so the reason counts cards at all three.
  it("words an extra-turn reason as cards at every bracket below High-Power", () => {
    const seat = (below: 1 | 2 | 3, have: number) =>
      ({ drivers: { kind: "ruledOut", below, reasons: [{ rule: "extraTurns", have, limit: 1 }] }, chip: null, rangeLine: null, seat: { you: false, displayName: named("Colin") } }) as never;
    expect(driversSentence(seat(3, 2))).toEqual({ lines: ["2 extra-turn cards, where Clash allows 1."] });
    expect(driversSentence(seat(2, 2))).toEqual({ lines: ["2 extra-turn cards, where Battlecruiser allows 1."] });
    expect(driversSentence(seat(1, 3))).toEqual({ lines: ["3 extra-turn cards, where Exhibition allows 1."] });
  });

  it("truncates a long unbroken display name and keeps its tag whole beside it", () => {
    const long = "Maximilianowiczaleksandrovski1";
    draw({ ...TABLES.T1, seats: TABLES.T1.seats.map((x) => (plain(x.displayName) === "Max" ? { ...x, displayName: named(long) } : x)) });
    const seat = seatOf(long);
    expect(within(seat).getByTestId("seat-name")).toHaveClass("min-w-0", "truncate");
    expect(within(seat).getByText(socialCopy.pods.notFriendTag)).toHaveClass("flex-none");
  });

  it("rides each range span on its own face's row when two ranges' faces share a column", () => {
    draw(TABLES.twoRanges);
    const spans = screen.getAllByTestId("read-span");
    expect(spans.map((el) => el.dataset.row).sort()).toEqual(["0", "1"]);
    expect(new Set(spans.map((el) => el.style.bottom)).size).toBe(2);
  });

  it("draws the setter's guests after the seats, counts them in the head and leaves the read alone (D10 G4)", () => {
    const guests = [{ key: "guest-1", name: "Sam Reyes" }];
    const bare = render(<TableBody view={TABLES.T5} now={NOW_FOR_SEATS} />);
    const spansBare = screen.queryAllByTestId("read-span").length;
    bare.unmount();
    render(<TableBody view={TABLES.T5} now={NOW_FOR_SEATS} guests={guests} />);
    const tile = screen.getByTestId("table-guest");
    expect(tile).toHaveTextContent("Sam Reyes");
    expect(tile).toHaveTextContent(copy.seat.guestSub);
    expect(meta()).toHaveTextContent(`${TABLES.T5.seats.length + 1} seated`);
    expect(screen.queryAllByTestId("read-span")).toHaveLength(spansBare);
  });

  it("a table set from Home draws its back row as Home (D10 G3)", () => {
    draw(TABLES.T5);
    expect(screen.queryByRole("link", { name: new RegExp(copy.page.backHome.replace("‹ ", "")) })).toBeNull();
    cleanup();
    render(<TableBody view={TABLES.T5} now={NOW_FOR_SEATS} fromHome />);
    expect(screen.getAllByRole("link", { name: new RegExp(copy.page.backHome.replace("‹ ", "")) })[0].getAttribute("href")).toBe("/");
  });
});
