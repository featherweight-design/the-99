// The made-up game behind the example and the visual guide (stack guide R2). Every card is one its player could really
// run: Ana's commander is blue and green, and yours is blue and black. Art is Scryfall's, as everywhere in the app.
import type { PlaySeat } from "../tracker/seat";
import type { Event } from "./stack";

const art = (id: string) => `https://cards.scryfall.io/art_crop/front/${id[0]}/${id[1]}/${id}.jpg`;
/** The example's three cards, by name. */
export const EXAMPLE_CARDS = { craterhoof: "Craterhoof Behemoth", counterspell: "Counterspell", swanSong: "Swan Song" } as const;
export const EXAMPLE_ART = {
  craterhoof: art("276f5cee-a501-4658-bd4d-7a044bf1ccbc"),
  counterspell: art("4f616706-ec97-4923-bb1e-11a69fbaa1f8"),
  swanSong: art("83d0b761-d694-4232-9f40-5bd8c82a05f1"),
} as const;

const seat = (n: number, name: string, commander: string, id: string): PlaySeat =>
  ({ seat: n, you: n === 0, name, art: art(id), partnerArt: null, commander, partner: null, deck: null }) as unknown as PlaySeat;
/** Yours first, then around the table. It is Ana's turn. */
export const EXAMPLE_SEATS: readonly PlaySeat[] = [
  seat(0, "Sam", "Yuriko, the Tiger's Shadow", "fe9be3e0-076c-4703-9750-2a6b0a178bc9"),
  seat(1, "Ana", "Zimone, Mystery Unraveler", "30f23588-5064-48d9-a271-039df757f8d2"),
  seat(2, "Ben", "Ashling, Flame Dancer", "40463be5-89e2-410b-9a4b-770f70d14293"),
  seat(3, "Cal", "Dina, Soul Steeper", "6ae992b6-506b-4667-884f-4f7fc075b71e"),
];
export const EXAMPLE_ACTIVE = 1;

const pass: Event = { t: "pass" };
const ana: Event = { t: "play", item: { name: EXAMPLE_CARDS.craterhoof, seat: 1, kind: "spell", art: EXAMPLE_ART.craterhoof, counters: false } };
const you: Event = { t: "play", item: { name: EXAMPLE_CARDS.counterspell, seat: 0, kind: "spell", art: EXAMPLE_ART.counterspell, counters: true } };
const swan: Event = { t: "play", item: { name: EXAMPLE_CARDS.swanSong, seat: 1, kind: "spell", art: EXAMPLE_ART.swanSong, counters: true } };
/** What each step adds: the copy has one line for each (`stackGuideCopy.example.steps`). */
export const EXAMPLE_STEPS: readonly (readonly Event[])[] = [
  [ana],
  [pass, pass, pass, you],
  [pass, swan],
  [{ t: "everyone" }],
  [{ t: "countered", id: 2 }],
  [{ t: "everyone" }],
];
