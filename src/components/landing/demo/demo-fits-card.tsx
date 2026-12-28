// The card a Find a deck read is about, drawn beside it as the app's card details stand beside that view: the art column's ground,
// the card, and its printing's price under it. A press opens the card's details, as every card in the demo does. The app hides the
// card on a phone, where the view covers the details; the demo has no details behind it, so there the card stands over the read.
import { cardDetailCopy } from "../../../lib/copy/card-carousel";
import type { DemoFits } from "../../../lib/demo/project-decks";
import { PriceTag } from "../../cards/price-tag";
import { ArtLayer } from "../../ui/art-layer";

export function DemoFitsCard({ name, shown, onOpen }: { name: string; shown: DemoFits["shown"]; onOpen: () => void }) {
  return (
    <div data-testid="demo-fits-card" className="flex flex-none flex-col items-center justify-center gap-[12px] bg-[color:var(--bg)] px-[16px] py-[20px] @min-[640px]:w-[280px] @min-[640px]:px-[24px] @min-[640px]:py-[28px]">
      <button
        type="button"
        onClick={onOpen}
        aria-label={cardDetailCopy.triggerAria(name)}
        className="relative aspect-[63/88] w-[160px] max-w-full cursor-pointer overflow-hidden rounded-[12px] border-0 bg-[color:var(--elevated)] p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] focus-visible:[outline-style:solid] @min-[640px]:w-full"
      >
        {shown.imageUri ? <ArtLayer src={shown.imageUri} /> : null}
      </button>
      {shown.price ? <PriceTag fact={shown.price.fact} newestAsOf={shown.price.newestAsOf} standalone /> : null}
    </div>
  );
}
