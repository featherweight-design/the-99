// What the row's other-ways press draws (`OtherWaysPress`): ⇄ for a cheaper stand-in, the spare glyph for a friend's spare, or both in
// one box. Its own file, reading nothing, so the landing demo's rows draw the press the deck page's do.
import { StandInGlyph } from "../decks/stand-in-glyph";
import { MarkedSpareGlyph, type SpareMark } from "./spare-key-item";

export function OtherWaysFace({ swap, spare, mark = null, oneLine = false }: { swap: boolean; spare: boolean; mark?: SpareMark; oneLine?: boolean }) {
  return (
    <span
      aria-hidden="true"
      // No pressed fill (#1875 draws none): the open modal is the state, and aria-expanded says it.
      // 8.4: centred. A lone ⇄ sits in a square (26 / 36 on the phone's two-line row); the glyph is drawn, not set in mono,
      // whose arrows ride above the centre line.
      className={`flex items-center justify-center bg-transparent [border:1px_solid_var(--border-strong)] ${swap && !spare ? (oneLine ? "size-[26px] rounded-[6px]" : "size-[36px] rounded-[9px] md:size-[26px] md:rounded-[6px]") : oneLine ? "h-[26px] gap-[6px] rounded-[6px] px-[7px]" : "h-[36px] gap-[8px] rounded-[9px] px-[10px] md:h-[26px] md:gap-[6px] md:rounded-[6px] md:px-[7px]"}`}
    >
      {swap ? <StandInGlyph testId="standin-glyph" className={`text-[color:var(--warning)] ${oneLine ? "size-[14px]" : "size-[16px] md:size-[14px]"}`} /> : null}
      {spare ? (
        <MarkedSpareGlyph mark={mark} size={16} testId="spare-glyph" />
      ) : null}
    </span>
  );
}
