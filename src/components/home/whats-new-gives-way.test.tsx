// A trade or an ask opened from What's new's Show all. Its sheet draws in the page, which Show all holds inert, so Show all
// gives way first and comes back when the reader closes it (#3371 for combos). Opened under it, both were dead to a press.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedView, HomeFeed } from "../../lib/feed/home";
import { named } from "../../lib/person-name/mint";
import { TradeSheetHost } from "../social/trade-sheet-host";
import { WhatsNew } from "./whats-new";

const m = vi.hoisted(() => ({ answer: vi.fn(), sheet: vi.fn(), ask: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => "/" }));
vi.mock("../../app/settings/feed-actions", () => ({ saveFeedKinds: vi.fn(), closeFeedOfferAction: vi.fn() }));
vi.mock("../../app/friends/spare-actions", () => ({ answerSpareAction: m.answer, answerOfferAction: vi.fn() }));
vi.mock("../../app/friends/trade-actions", () => ({ openTradeSheetAction: m.sheet }));
vi.mock("../cards/card-detail-provider", async () => (await import("../../test/card-detail-mock")).withSplitHooks({ useCardDetailIfAny: () => null }));
vi.mock("../social/trade-ask", async (original) => ({
  ...(await original<typeof import("../social/trade-ask")>()),
  useTradeAsk: () => ({ open: m.ask, stateFor: () => null, has: () => true }),
}));
vi.mock("../social/trade-sheet", () => ({
  TradeSheet: ({ onClose, onLeave }: { onClose: () => void; onLeave: () => void }) => (
    <div data-testid="trade">
      <button type="button" onClick={onClose}>close the trade</button>
      <button type="button" onClick={onLeave}>leave the trade</button>
    </div>
  ),
}));

const NOW = "2026-10-22T12:00:00.000Z";
const PETER = { publicId: "pub-peter", displayName: named("Peter") };
const view = (n: number, o: Partial<FeedView> = {}): FeedView => ({
  key: `k${n}`, kind: "new-set", at: new Date(Date.parse(NOW) - n * 3_600_000).toISOString(), unseen: false,
  card: null, friend: null, href: `/collection/sets/s${n}`, opens: null, outbound: null, name: `Set ${n}`, setSize: null, owned: null, drop: null, combo: null, answer: null, askable: false, ...o,
});
const CARD = { oracleId: "sol", name: "Sol Ring", image: null, art: null, colorIdentity: [] };
const ASKED = view(6, { kind: "spare-request", href: null, name: null, card: CARD, friend: PETER, ask: { id: "req-1", spare: 2, copies: 1, deckName: null, daysLeft: 13 } });
const MATCH = view(7, { kind: "trade-match", href: "/friends/pub-peter/spares", name: null, card: CARD, friend: PETER, askable: true });
const FEED: HomeFeed = { chosen: true, on: ["new-set"], items: [1, 2, 3, 4, 5].map((n) => view(n)).concat(ASKED, MATCH), unseen: 0, lead: null };

const showAll = () => document.querySelector<HTMLElement>("[data-feed-sheet]");
const row = (item: FeedView) => showAll()!.querySelector<HTMLElement>(`[data-feed-key="${item.key}"]`)!;
function openShowAll() {
  render(<TradeSheetHost><WhatsNew feed={FEED} now={NOW} /></TradeSheetHost>);
  fireEvent.click(screen.getByRole("button", { name: "Show all 7" }));
}
async function makeItATrade() {
  openShowAll();
  fireEvent.click(row(ASKED).querySelector<HTMLElement>("[data-row-ask] button")!);
  fireEvent.click(await within(row(ASKED)).findByTestId("ask-back"));
  await screen.findByTestId("trade");
}

beforeEach(() => {
  m.answer.mockReset().mockResolvedValue({ ok: true });
  m.sheet.mockReset().mockReturnValue(new Promise(() => {}));
  m.ask.mockReset();
});
afterEach(cleanup);

describe("Show all gives way to a trade", () => {
  it("closes before the trade opens, and comes back on the same row, still a receipt", async () => {
    await makeItATrade();
    expect(showAll()).toBeNull();
    fireEvent.click(screen.getByText("close the trade"));
    await waitFor(() => expect(showAll()).not.toBeNull());
    expect(screen.queryByTestId("trade")).toBeNull();
    // The answer was given: the row comes back as its receipt, never as an ask to answer again.
    expect(within(row(ASKED)).getByTestId("ask-back")).toHaveFocus();
    expect(row(ASKED).querySelector("[data-row-ask]")).toBeNull();
  });

  it("stays closed when the trade gives way to something else", async () => {
    await makeItATrade();
    fireEvent.click(screen.getByText("leave the trade"));
    await waitFor(() => expect(screen.queryByTestId("trade")).toBeNull());
    await new Promise((r) => setTimeout(r, 20));
    expect(showAll()).toBeNull();
  });
});

describe("Show all gives way to an ask", () => {
  it("closes before the friend's spares open, and comes back when they close", async () => {
    openShowAll();
    fireEvent.click(row(MATCH).querySelector<HTMLElement>("[data-trade-ask-press]")!);
    await waitFor(() => expect(m.ask).toHaveBeenCalledTimes(1));
    expect(showAll()).toBeNull();
    const [oracleId, friend, , closed] = m.ask.mock.calls[0];
    expect([oracleId, friend]).toEqual(["sol", "pub-peter"]);
    closed();
    await waitFor(() => expect(showAll()).not.toBeNull());
  });
});
