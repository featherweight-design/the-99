import type { ReactNode } from "react";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "./deck-box";

/**
 * One Stats card: the deck tabs' one box (`DeckBox`, deck details refresh), so a Stats card heads the way every other
 * deck-tab box does: the band's diamond, the display face and the mono count on the rail ground, a hairline under it.
 * The denominator is the band's count; an ⓘ sits at the band's end. A link or footnote goes in the foot band.
 * The figure role and its label stay on the box (decks stats R3, Hugh 2026-12-10: line up with the heading sweep).
 */
export function Shell({ title, id, label, denom, info, describedBy, foot, children }: { title: string; id: string; label?: string; denom?: string; info?: ReactNode; describedBy?: string; foot?: ReactNode; children?: ReactNode }) {
  return (
    <DeckBox role="figure" aria-label={label ?? title} aria-describedby={describedBy} data-stats-card={id} className="mt-0!">
      <DeckBoxBand as="h3" title={title} count={denom ? <span className="whitespace-nowrap">{denom}</span> : undefined} aside={info} />
      {children ? <div className="flex flex-col gap-[16px] px-[14px] py-[16px] md:px-[16px]">{children}</div> : null}
      {foot ? <DeckBoxFoot>{foot}</DeckBoxFoot> : null}
    </DeckBox>
  );
}
