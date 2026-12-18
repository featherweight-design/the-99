import { guildLabel } from "../../lib/copy/color-labels";
import { publicDeckCopy } from "../../lib/copy/public-deck";
import type { PublicDeck } from "../../lib/social/public-deck";
import { cutAtWord } from "../../lib/public/preview";
import { printedNameOf } from "../../lib/cards/printed-name";

/**
 * The public deck page's link preview (public deck link L10): its description and the image's figures. Pure. The deck's
 * own name, its commanders, its size and identity; never the owner's name.
 */
type PreviewDeck = Pick<PublicDeck, "name" | "commanders" | "built" | "colorIdentity" | "artCropUri">;

const identityOf = (colors: string[]) => (colors.length === 0 ? publicDeckCopy.page.colorless : guildLabel(colors.map((x) => x.toUpperCase())));
const countOf = (deck: PreviewDeck) => deck.built + deck.commanders.length;
const commandersOf = (deck: PreviewDeck) => deck.commanders.map((x) => printedNameOf(x)).join(" + ");

/** "1 card", or "1,204 cards". */
export function cardsCount(count: number): string {
  return count === 1 ? publicDeckCopy.page.oneCard : publicDeckCopy.page.cards(count.toLocaleString("en-US"));
}

export function publicDeckDescription(deck: PreviewDeck): string {
  return cutAtWord(publicDeckCopy.linkPreview.description(commandersOf(deck), cardsCount(countOf(deck)), identityOf(deck.colorIdentity)));
}

/** What the preview image draws. */
export function publicDeckPreview(deck: PreviewDeck) {
  return {
    name: deck.name,
    commanders: commandersOf(deck),
    count: countOf(deck),
    identity: identityOf(deck.colorIdentity),
    colorIdentity: deck.colorIdentity,
    artCropUri: deck.artCropUri,
  };
}
