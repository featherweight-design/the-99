import { creatorNoteCopy } from "../../../lib/copy/discovery";

// Hugh's card, drawn small: the art crop of `creatorNoteCopy.face`. The note's head draws it 56 and 64 wide, over the band,
// and About's row draws it 40. Decoration, so no alt: the title beside it names the thing.
export function CreatorFace({ className }: { className: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a card's art crop served as-is from Scryfall's image host, like every card art in the app
    <img src={creatorNoteCopy.face.artCrop} alt="" draggable={false} className={`flex-none object-cover ${className}`} />
  );
}
