import type { CSSProperties } from "react";

/**
 * The app's dropdown and disclosure chevron size (bug batch 2026-10-12, Hugh: "make them
 * consistent with the prevailing standard"). 13px is the size most chevrons a reader meets were
 * already drawn at: the wide filter chassis triggers and the deck list's sort inherit it from
 * their 13px labels (measured on `/collection`, `/commanders`, `/discover`, `/decks` and a deck
 * page). The rest were set one by one, from 9px to 14px, and the compact (phone) chassis trigger
 * inherited 12.5px. At the small end the glyph reads as punctuation rather than as a control
 * (the cost strip's H15 note says the same of 11px).
 *
 * `leading-none`, so a 13px glyph beside an 11px label does not stretch the line box it sits in.
 */
export const CHEVRON_CLASS = "text-[13px] leading-none";

/** The gap a text label keeps from its trailing chevron: the filter chassis trigger's. */
export const CHEVRON_GAP_CLASS = "gap-[8px]";

/**
 * The app's one chevron (Hugh, 2026-10-15). Two kinds, both turning on the shared quick motion:
 *
 *  - `menu` (a menu or select: it opens a list): ▾ closed, turned 180° to ▴ when open.
 *  - `disclosure` (content that unfolds in place): ▸ closed, turned 90° to ▾ when open.
 *
 * One drawn glyph per kind, turned by `transform` rather than swapped for another character, so the change
 * animates (`transition-transform` takes `--motion-quick` and `--motion-ease` from the theme, and
 * `motion-reduce` snaps it). Decorative: the trigger carries `aria-expanded`, never the icon. `open` is the
 * trigger's own `aria-expanded`.
 */
export type ChevronKind = "menu" | "disclosure";

export function Chevron({
  kind = "menu",
  open = false,
  className,
  style,
}: {
  kind?: ChevronKind;
  open?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const turned = open ? (kind === "menu" ? "rotate-180" : "rotate-90") : "";
  const base = `${CHEVRON_CLASS} inline-block flex-none transition-transform motion-reduce:transition-none ${turned}`;
  return (
    <span aria-hidden="true" data-chevron={kind} data-open={open ? "true" : "false"} className={className ? `${base} ${className}` : base} style={style}>
      {kind === "menu" ? "▾" : "▸"}
    </span>
  );
}

/**
 * The trailing arrow on a forward button ("Continue to import →"). The glyph is inked at the label's own size,
 * but an arrow's head is short and thin, and on a phone it read small beside a 15px semibold label (Hugh,
 * 2026-11-29). So it is drawn 1.25em, on its own line box so it does not stretch the label's. The label's text
 * and the button's accessible name are unchanged: the glyph stays in the copy string, and is split out only here.
 *
 * The arrow's ink is centred on the label's VISUAL centre: the midline of its lowercase body, baseline minus half the
 * x-height. It was first centred on the label's text box (Hugh, 2026-11-30: it sat bottom-aligned), but the box's
 * centre sits above the x-height midline, so the arrow then read as too high on Help me choose and Browse precons
 * (Hugh, 2026-12-03, third report). Facts that set the numbers, all measured by `pnpm probe:arrow-center`:
 * - The glyph is always Plex Sans. Plex Mono draws its arrow about 0.09em higher, so one offset could not centre
 *   both; one arrow everywhere also reads as one icon.
 * - `top` moves the arrow in every layout, a flex row (`inline-flex items-center`, where `vertical-align` does
 *   nothing) included; `-top-[0.084em]` is the lift that centres it on the x-height midline there.
 * - Inline after text, the box sits on the label's baseline; the `vertical-align` lowers it 0.114em, which with the
 *   `top` lift lands the ink on the same midline.
 */
export const ARROW_CLASS = "relative -top-[0.084em] font-sans text-[1.25em] leading-none align-[-0.114em]";

/**
 * The arrow never wraps onto a line of its own (Hugh, 2026-11-30): the label's last word and the arrow sit in one
 * `whitespace-nowrap` span, so a narrow cell carries the word down with the arrow. The text is unchanged, so the
 * accessible name is too. A consumer drawing the arrow inline after its own text joins them with a no-break space.
 *
 * `tightOnPhone` drops the space before the arrow below `md` ("consider→"), for the deck's role counter cells, whose
 * phone width cannot hold the space (Hugh, 2026-11-30). Desktop keeps it.
 */
export function ArrowLabel({ children, tightOnPhone = false }: { children: string; tightOnPhone?: boolean }) {
  const at = children.lastIndexOf("→");
  if (at < 0 || children.slice(at + 1).trim() !== "") return <>{children}</>;
  const label = children.slice(0, at);
  const lastWord = label.search(/\S*\s*$/);
  const tail = label.slice(lastWord);
  const word = tail.trimEnd();
  const space = tail.slice(word.length);
  return (
    <span>
      {label.slice(0, lastWord)}
      <span className="whitespace-nowrap">
        {word}
        {tightOnPhone && space ? <span className="hidden md:inline">{space}</span> : space}
        <span className={ARROW_CLASS}>→</span>
      </span>
    </span>
  );
}
