"use client";
// The strip under a friend's head: Decks, Spares, Wishlist (Hugh, 2026-12-05, the Wishlist tab now trades; it was Decks, Wishlist, Spares from 2026-10-30), the Collection place's own `PlaceStrip`
// with each tab's figure after its label. Mounted once by the page group's layout, so a tab press swaps the page below
// and never remounts it. A tab with no figure is absent (every tab follows Friends alone now the wishlist's switch is retired).

import { usePathname } from "next/navigation";
import { socialCopy } from "../../lib/copy/social";
import { tradeCopy } from "../../lib/copy/trades";
import type { TargetId } from "../../lib/discovery/targets";
import { PlaceStrip, type PlaceTab } from "../place/place-strip";
import { usePendingContentScope } from "../shell/pending-report";

const p = socialCopy.friendPage;

export type FriendTab = "spares" | "wishlist" | "decks";

/** Which tab a path is, for a friend's public id; null for any other path. */
export function friendTabFromPathname(pathname: string, publicId: string): FriendTab | null {
  const base = `/friends/${publicId}`;
  if (pathname === base) return "decks";
  if (pathname === `${base}/wishlist`) return "wishlist";
  if (pathname === `${base}/spares`) return "spares";
  return null;
}

/**
 * Confines the navigation-pending overlay to the tab body when a press stays on this friend's three tabs, as
 * `CollectionContentScope` does for Collection and Commanders: without it a slow tab switch paints the escalation screen
 * over the whole shell `<main>`, so the head and the strip vanish mid-switch. A press anywhere else escalates as before.
 */
export function FriendTabsScope({ publicId, children }: { publicId: string; children: React.ReactNode }) {
  const ref = usePendingContentScope((pathname) => friendTabFromPathname(pathname, publicId) !== null);
  return (
    <div ref={ref as React.Ref<HTMLDivElement>} className="flex min-w-0 flex-1 flex-col">
      {children}
    </div>
  );
}

/** A friend's page tour's stops (walkthroughs plan, PR F): each tab registers as its stop's target, lit and never entered. */
export const FRIEND_TAB_TARGETS: Record<FriendTab, TargetId> = {
  decks: "tour:friend-decks",
  wishlist: "tour:friend-wishlist",
  spares: "tour:friend-spares",
};

/** The board's friend strip: 18 under the head and bled to the phone's edges, flush left from desktop. */
const FRIEND_STRIP_FRAME = "mt-[18px] -mx-[14px] pl-[6px] pr-[4px] md:mx-0 md:mt-[22px] md:px-0";

export function FriendStrip({
  publicId,
  counts,
  tradeWaits = false,
  sparesUncounted = false,
}: {
  publicId: string;
  /** Each drawn tab's figure; a tab with no entry is not drawn. Decks is first, the page's default (Hugh, 2026-10-30). */
  counts: Partial<Record<FriendTab, number>>;
  /** A trade with this friend waits on the reader: Spares wears the accent diamond, and is drawn even with no spares. */
  tradeWaits?: boolean;
  /** The friend shares no spares with the reader (Social R3 addendum, E1): Spares is drawn with no figure, as a 0 would
   *  say they have none, and stays reachable from every tab for Ask {name} to share. */
  sparesUncounted?: boolean;
}) {
  const current = friendTabFromPathname(usePathname(), publicId) ?? "decks";
  const base = `/friends/${publicId}`;
  const all: (PlaceTab & { place: FriendTab })[] = [
    { place: "decks", href: base, label: p.tabs.decks, count: counts.decks },
    { place: "spares", href: `${base}/spares`, label: p.tabs.spares, count: counts.spares ?? (tradeWaits ? 0 : undefined),
      waits: tradeWaits ? tradeCopy.tabWaits : undefined },
    { place: "wishlist", href: `${base}/wishlist`, label: p.tabs.wishlist, count: counts.wishlist },
  ];
  const tabs = all.filter((t) => t.count !== undefined || t.place === current || (t.place === "spares" && sparesUncounted));
  return <PlaceStrip tabs={tabs} current={current} ariaLabel={p.tabsAria} testIdPrefix="friend-tab" frame={FRIEND_STRIP_FRAME} fill targets={FRIEND_TAB_TARGETS} />;
}
