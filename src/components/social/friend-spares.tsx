"use client";
// Friends with a spare of one card (Social R2 PR 8a; handoff R3 `Option B opened` O1 and O2, `Spares` S3): the
// stand-ins modal's section, and the read that feeds it. View only (Q3): a row names the friend, the pods their share
// reaches the reader through and how many they hold spare, and nothing on it is pressable.
//
// With spare requests on (`SOCIAL_FRIENDS_ENABLED` since their own switch retired, plan `2026-10-22-spare-requests.md` PR 3b; handoff
// `design_handoff_the99_spare_requests`, calls 2, 4 and 6), each row is one line of status with ONE thing on the right
// (Ask, Ask instead, Ask again, or Requested, Accepted, Declined), the foot line moves behind an ⓘ on the head, and one
// state sentence sits under the rows. Off, the section is as shipped.

import { captureClientError } from "../../lib/sentry/capture-client";
import { useContext, useEffect, useState } from "react";
import type { FriendSpare } from "../../lib/social/spares";
import { spareCopy } from "../../lib/copy/social";
import { PersonName, PersonText } from "../../lib/person-name";
import { Face } from "./face";
import { useGotIt } from "../decks/got-it";
import { SpareChip } from "./spare-key-item";
import { useCartGotIt } from "../decks/cart/cart-got-it";
import { RequestSection, SpareRequestsContext, orderSparesFirst, type SectionCard } from "./friend-spare-rows";

// The rows with Ask are drawn in `friend-spare-rows.tsx`, and the key's glyphs and marks in `spare-key-item.tsx` (split 5i); re-exported
// so existing imports keep working.
export { MarkedSpareGlyph, SpareGlyph, cardMark, type SpareMark } from "./spare-key-item";
export * from "./friend-spare-rows";

/**
 * One card's spares from the uncached route (`GET /api/friend-spares`). Null on any failure: a spare is absent on
 * failure (G3), never an error the modal has to draw.
 */
export async function fetchCardSpares(oracleId: string): Promise<FriendSpare[] | null> {
  try {
    const res = await fetch(`/api/friend-spares?ids=${encodeURIComponent(oracleId)}`, { cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { spares?: FriendSpare[] } | null;
    return Array.isArray(body?.spares) ? body.spares.filter((s) => s.oracleId === oracleId) : null;
  } catch (e) {
    captureClientError("friend.spares-read", e);
    return null;
  }
}

/**
 * The card's spares as the modal reads them: `loading` until the route answers, then the rows (empty when nobody
 * has one, or when the read failed).
 */
export function useCardSpares(oracleId: string): FriendSpare[] | "loading" {
  const [read, setRead] = useState<{ oracleId: string; spares: FriendSpare[] } | null>(null);
  useEffect(() => {
    let live = true;
    void fetchCardSpares(oracleId).then((spares) => {
      if (live) setRead({ oracleId, spares: spares ?? [] });
    });
    return () => {
      live = false;
    };
  }, [oracleId]);
  return read?.oracleId === oracleId ? read.spares : "loading";
}

/**
 * The section: its head, a row per friend, and the foot line saying what a spare is. With spare
 * requests on (and the card given), the rows ask instead (`RequestSection`).
 */
export function FriendSpareSection({ spares, card, first }: { spares: readonly FriendSpare[]; card?: SectionCard; first?: string }) {
  const requests = useContext(SpareRequestsContext);
  // Both providers mount only with mark-bought on (the deck page's and the cart's), so either one means a buy press.
  const deckGotIt = useGotIt();
  const cartGotIt = useCartGotIt();
  const canBuy = deckGotIt !== null || cartGotIt !== null;
  if (requests && card) return <RequestSection spares={spares} card={card} requests={requests} first={first} canBuy={canBuy} />;
  const rows = orderSparesFirst(spares, first);
  return (
    <section aria-label={spareCopy.modalTitleSpares} data-testid="friend-spares" className="flex flex-col">
      <div className="pb-[6px]">
        <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[color:var(--fg-faint)]">{spareCopy.section(rows.length)}</span>
      </div>
      <ul role="list" className="m-0 list-none p-0">
        {rows.map((s) => (
          <li key={s.friend.publicId} data-testid="friend-spare" className="flex items-center gap-[12px] py-[9px]">
            <Face name={s.friend.displayName} commander={s.friend.commander} size={30} />
            <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
              <b className="truncate text-[15px] font-semibold text-[color:var(--fg)]"><PersonName n={s.friend.displayName} /></b>
              {/* The pods wrap rather than truncate: they are why this friend can see you, and an ellipsis hid the second
                  one at 390 (bb's R2 walk). */}
              <span className="font-mono text-[11.5px] leading-[1.45] text-[color:var(--fg-faint)] [overflow-wrap:anywhere] [text-wrap:pretty]">
                <PersonText text={spareCopy.via(s.friend.pods)} />
              </span>
            </span>
            <SpareChip>{spareCopy.count(s.spare)}</SpareChip>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-[4px] text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)] [text-wrap:pretty]">{spareCopy.foot}</p>
    </section>
  );
}

