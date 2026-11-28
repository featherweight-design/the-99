// @vitest-environment jsdom
// The friend page's content scope (walk fixes 2026-11-28): a press between this friend's three tabs confines the
// pending overlay to the tab body, so the head and the strip stay; a press anywhere else escalates over the shell.
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const scope = vi.hoisted(() => ({ contains: null as ((pathname: string) => boolean) | null }));
vi.mock("../shell/pending-report", () => ({
  usePendingContentScope: (contains: (pathname: string) => boolean) => {
    scope.contains = contains;
    return { current: null };
  },
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/friends/p-colin" }));

const { FriendTabsScope } = await import("./friend-strip");

describe("FriendTabsScope", () => {
  it("holds this friend's three tabs and nothing else", () => {
    render(<FriendTabsScope publicId="p-colin"><p>tab</p></FriendTabsScope>);
    const contains = scope.contains!;
    expect(contains("/friends/p-colin")).toBe(true);
    expect(contains("/friends/p-colin/wishlist")).toBe(true);
    expect(contains("/friends/p-colin/spares")).toBe(true);
    expect(contains("/friends/p-sol")).toBe(false);
    expect(contains("/friends/p-sol/wishlist")).toBe(false);
    expect(contains("/decks")).toBe(false);
  });
});
