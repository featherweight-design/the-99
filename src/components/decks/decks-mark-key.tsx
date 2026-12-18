import { deckNoticesCopy } from "../../lib/copy/notices";
import type { DeckListItem } from "../../lib/decks/read";
import { KEY_BOX, MarkKey, type MarkKeyEntry } from "./mark-key";
import { NoticeMark } from "./notice-tag";
import { HiddenFromFriendsGlyph } from "./hidden-from-friends-mark";
import { socialCopy } from "../../lib/copy/social";
import { PublicLinkGlyph } from "./public-link-mark";
import { publicDeckCopy } from "../../lib/copy/public-deck";

/**
 * The /decks key for the tile's notice mark (tile marker addendum §3): how a phone player, with no
 * hover, learns what a red or blue-grey `!` means. The shipped `MarkKey`, as the tile list's FIRST
 * item, at both widths. An `<li>` spanning the grid, since the tiles are a `<ul>` (F21).
 *
 * CONDITIONAL, like the row key's `buy` and `proxy`: an entry is drawn only when a tile in the
 * decks SHOWN (the current shelf and filter) draws that mark, and the line is absent when none does.
 *
 * The sample is the real mark, re-grounded: the key sits on the page, so its tint mixes into `--bg`
 * (the canvas) rather than the tile's `--surface-inset`.
 */
export function DecksMarkKey({ decks, friends = false, publicLinks = false }: {
  decks: readonly Pick<DeckListItem, "notice" | "hiddenFromFriends" | "publicToken">[];
  /** `SOCIAL_FRIENDS_ENABLED` for the reader: the tile draws its hidden glyph only then, so the key explains it only then. */
  friends?: boolean;
  /** `PUBLIC_DECK_LINKS_ENABLED` for the reader: the tile draws its link glyph only then. */
  publicLinks?: boolean;
}) {
  const copy = deckNoticesCopy.mark.key;
  const marks: MarkKeyEntry[] = [];
  if (decks.some((d) => d.notice && d.notice.kind !== "unread")) {
    marks.push({ id: "notLegal", sample: <NoticeMark notice={{ kind: "notLegalUnread", count: 1, dataUnread: 0 }} ground="--bg" />, word: copy.notLegal });
  }
  if (decks.some((d) => d.notice?.kind === "unread")) {
    marks.push({ id: "unread", sample: <NoticeMark notice={{ kind: "unread", count: 1 }} ground="--bg" />, word: copy.unread });
  }
  // Friend decks (README 4): the glyph a tile draws for a deck hidden on its own.
  if (friends && decks.some((d) => d.hiddenFromFriends === true)) {
    marks.push({
      id: "hiddenFromFriends",
      sample: <span className="inline-flex text-[color:var(--fg-muted)]"><HiddenFromFriendsGlyph size={16} /></span>,
      word: socialCopy.hideDeck.key,
    });
  }
  // Public deck link R2: the glyph a tile draws for a deck with a live link.
  if (publicLinks && decks.some((d) => Boolean(d.publicToken))) {
    marks.push({ id: "publicLink", sample: <span className="inline-flex text-[color:var(--fg-muted)]"><PublicLinkGlyph size={16} /></span>, word: publicDeckCopy.menu.key });
  }
  if (marks.length === 0) return null;
  return (
    <li data-decks-mark-key className={`col-span-full flex-none ${KEY_BOX}`}>
      <MarkKey marks={marks} regionAria={copy.regionAria} phoneColumns={3} />
    </li>
  );
}
