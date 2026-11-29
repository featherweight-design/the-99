// MarkKey — one line under the decklist toolbar that decodes the marks on the
// rows — or, since card captions (R1), the card tiles — below it.
//
// It exists because the marks are one character each. A glyph identifies and
// cannot teach, so something on the surface has to say the word — and once marks
// are a FAMILY (money, proxy, and whatever comes next) a reader cannot learn a
// hue per mark either, because the token contract has four hue families and all
// four are booked. The system is: the glyph identifies, the key decodes, and
// colour only says "there is a mark here".
//
// IT RENDERS WHAT IT IS GIVEN, and nothing at all when given nothing — an empty
// legend is furniture, and this app is strict about that. It takes the marks as
// DATA rather than hardcoding a set, because it is the surface every future mark
// is added to.
//
// WHAT THE CALLER PASSES IS THE CALLER'S RULE, and the two kinds differ:
//
//   `buy` and `proxy` are CONDITIONAL, because they describe the rows below — an
//   unconditional buy entry prints `not owned` over a deck whose rows the player
//   owns, which is the falsehood this component was built to prevent.
//
//   The three bracket facts are UNCONDITIONAL on a surface that can draw them,
//   because a fact entry defines a glyph and claims nothing about any row. A
//   player scanning for Game Changers needs the entry before they find one, and
//   a collection holding none is not a collection the vocabulary is false for.
//
// The rule both obey: never gloss a mark the reader cannot find on this screen.
// That is why the facts are absent in card view, where no tile draws one.

import type { ReactNode } from "react";
import { proxyCopy } from "../../lib/copy/proxies";

/**
 * THE KEY BOX (keys addendum K0, R2): every key at the top of a card list sits in this one box, the deck page's keys box
 * made the house container. A hairline, 12px corners, no fill, so it reads as a legend over the list and never as a
 * card in it. A box with more than the key (Lock cards, Consider's notes, the Shopping key over the mark key) stacks
 * them inside at 8px. `MarkKey boxed` draws it around one key; a caller stacking several keys wraps them in this.
 */
export const KEY_BOX = "flex flex-col gap-[8px] rounded-[12px] border border-solid border-[color:var(--border)] px-[14px] py-[11px] md:px-[16px] empty:hidden";

/** `testId` rides on the entry's own span, for a key whose items tests find one by one (the Shopping key's spare and over items). */
export type MarkKeyEntry = { id: string; sample: ReactNode; word: string; testId?: string };

export function MarkKey({
  marks,
  regionAria = proxyCopy.key.regionAria,
  phoneColumns,
  keepColumnsFromMd,
  boxed = false,
}: {
  marks: MarkKeyEntry[];
  /**
   * Equal-width columns below `md` instead of the wrapping line (H7, Hugh's walk
   * 2026-10-02). Wrapped, the collection's key broke wherever its words happened to
   * end, so its entries sat at a different place on every line. Opt-in, so every
   * other key is unchanged; from `md` it wraps as before (unless `keepColumnsFromMd`).
   */
  phoneColumns?: 2 | 3;
  /**
   * Keep `phoneColumns` from `md` too, for a key in a column that stays narrow on desktop (Rule 0's read, a 392px column,
   * small items: Rule 0 revisions item 1). Without `phoneColumns` it does nothing; every other key wraps from `md` as before.
   */
  keepColumnsFromMd?: boolean;
  /** Draw the key inside `KEY_BOX`. Off by default so a key a caller already boxes (or one in the out-of-scope surfaces) is unchanged. */
  boxed?: boolean;
  /**
   * The group's own label, taken as data for the same reason the marks are: the
   * card view mounts a second instance over cards rather than rows, and its
   * label cannot be the list's. Defaulted, so the list's call site is unchanged.
   */
  regionAria?: string;
}) {
  if (marks.length === 0) return null;
  const key = (
    <div
      role="group"
      aria-label={regionAria}
      // Wraps rather than scrolls: it grows by one pair per mark, and a
      // horizontally scrolling legend on a phone is a control nobody presses.
      className={[
        phoneColumns === 3
          ? keepColumnsFromMd ? "grid grid-cols-3" : "grid grid-cols-3 md:flex md:flex-wrap"
          : phoneColumns === 2
            ? keepColumnsFromMd ? "grid grid-cols-2" : "grid grid-cols-2 md:flex md:flex-wrap"
            : "flex flex-wrap",
        "items-center gap-x-[12px] gap-y-[6px] font-mono text-[10px] md:text-[10.5px]",
      ].join(" ")}
      style={{ color: "var(--fg-faint)" }}
    >
      {marks.map((mark) => (
        // The real mark at its real size beside the word, so the line is a
        // SAMPLE rather than a description of one.
        <span key={mark.id} data-testid={mark.testId} className="inline-flex items-center gap-[5px]">
          {/* The sample is DECORATIVE here: it is the same component the rows
              draw, so it carries that mark's own `sr-only` word — and this line
              says the word right beside it. Left spoken, every key entry read
              its mark twice, and the whole legend became a second copy of the
              row vocabulary in the reading order. */}
          {/* A flex container rather than an inline wrapper: the lock's sample is itself inline-flex, and inside
              an inline span it sits on the text baseline, so the line box grew by the strut and the first lock
              stretched the key's slot by 2.8px. As the child of a flex container it is a flex item with its
              own height. */}
          <span aria-hidden="true" className="inline-flex items-center">{mark.sample}</span>
          <span>{mark.word}</span>
        </span>
      ))}
      {/* The about page does not exist yet, so its door is ABSENT rather than
          dead. When it lands, this is where it goes. */}
    </div>
  );
  return boxed ? <div className={KEY_BOX}>{key}</div> : key;
}
