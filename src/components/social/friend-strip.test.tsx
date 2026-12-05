// The friend strip's Spares tab (friend trades, Spares S0): an accent diamond, read aloud, while a trade with this
// friend waits on the reader, and the tab drawn for it even when the friend offers no spares.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tradeCopy } from "../../lib/copy/trades";
import { FRIEND_TAB_TARGETS, FriendStrip } from "./friend-strip";

vi.mock("next/navigation", () => ({ usePathname: () => "/friends/p-colin" }));
vi.mock("../shell/pending-reporter", () => ({ PendingReporter: () => null }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
afterEach(cleanup);

describe("FriendStrip's trade diamond", () => {
  it("marks Spares, read aloud, while a trade waits on the reader", () => {
    render(<FriendStrip publicId="p-colin" counts={{ decks: 2, spares: 3 }} tradeWaits />);
    const waits = screen.getByTestId("friend-tab-spares-waits");
    expect(waits.textContent).toContain(tradeCopy.tabWaits);
  });

  it("draws no diamond when nothing waits", () => {
    render(<FriendStrip publicId="p-colin" counts={{ decks: 2, spares: 3 }} />);
    expect(screen.getByTestId("friend-tab-spares")).toBeTruthy();
    expect(screen.queryByTestId("friend-tab-spares-waits")).toBeNull();
  });

  it("draws Spares for a waiting trade even when the friend offers no spares", () => {
    render(<FriendStrip publicId="p-colin" counts={{ decks: 2 }} tradeWaits />);
    expect(screen.getByTestId("friend-tab-spares-waits")).toBeTruthy();
    cleanup();
    render(<FriendStrip publicId="p-colin" counts={{ decks: 2 }} />);
    expect(screen.queryByTestId("friend-tab-spares")).toBeNull();
  });

  it("draws Spares with no figure when the friend shares none with the reader (Social R3 addendum, E1)", () => {
    render(<FriendStrip publicId="p-colin" counts={{ decks: 2 }} sparesUncounted />);
    expect(screen.getByTestId("friend-tab-spares")).toBeTruthy();
    expect(screen.queryByTestId("friend-tab-spares-count")).toBeNull();
  });
});

describe("FriendStrip's order", () => {
  it("runs Decks, Spares, Wishlist (the Wishlist tab now trades)", () => {
    const { container } = render(<FriendStrip publicId="p-colin" counts={{ decks: 2, wishlist: 1, spares: 3 }} />);
    const ids = ["decks", "spares", "wishlist"].map((t) => container.innerHTML.indexOf(`data-testid="friend-tab-${t}"`));
    expect(ids.every((i) => i >= 0)).toBe(true);
    expect([...ids].sort((a, b) => a - b)).toEqual(ids);
  });
});

// A friend's page tour lights each tab by its target (walkthroughs plan, PR F).
describe("FriendStrip's tour targets", () => {
  it("draws each tab's target over that tab", () => {
    render(<FriendStrip publicId="p-colin" counts={{ decks: 2, wishlist: 1, spares: 3 }} />);
    for (const tab of ["decks", "wishlist", "spares"] as const) {
      expect(screen.getByTestId(`friend-tab-${tab}`).querySelector(`[data-target="${FRIEND_TAB_TARGETS[tab]}"]`)).not.toBeNull();
    }
  });
});
