// The landing demo's made-up friends with a spare: two of the three who sit at the last step's table (`demo/tracker-game.ts`), as the
// app's friend rows draw a friend. Here because a friend's name is minted only in this folder. Constants: no person, no read.
import { named } from "../person-name/mint";
import type { FriendSpare, SpareFriend } from "./spares";

const friend = (name: string, commander: string, printing: string): SpareFriend => ({
  publicId: `demo-${name.toLowerCase()}`,
  displayName: named(name),
  commander: { oracleId: printing, name: commander, artCropUri: `https://cards.scryfall.io/art_crop/front/${printing[0]}/${printing[1]}/${printing}.jpg` },
  pods: [named("Game night")],
});

const JACE = friend("Jace", "Talrand, Sky Summoner", "1be3ed47-072e-481a-b3d9-dc232ac4b24f");
const LILIANA = friend("Liliana", "Meren of Clan Nel Toth", "508b1442-bf2c-4ad6-9bcf-bd894e081ab6");

/** Who has a spare, by the card's name; the step looks each up on its own list. */
const SPARES: Readonly<Record<string, readonly SpareFriend[]>> = { "Commander's Plate": [JACE], "Lotus Petal": [LILIANA] };

export function demoSparesOf(cards: readonly { oracleId: string; name: string }[]): Map<string, FriendSpare[]> {
  return new Map(cards.flatMap(({ oracleId, name }) => (SPARES[name] ? [[oracleId, SPARES[name].map((f) => ({ oracleId, friend: f, spare: 1 }))] as const] : [])));
}
