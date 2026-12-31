import { named } from "../src/lib/person-name/mint";
const W = window as any;
const d = (id: string, name: any, cmd: string, art: string) => ({ deckId: id, name, commanderName: cmd, artCropUri: `art/${art}.jpg` });
export const mine = [d("d1", "Ghalta Stompy", "Ghalta, Primal Hunger", "ghalta"), d("d2", "Sai Thopters", "Sai, Master Thopterist", "sai"), d("d3", "Giada Angels", "Giada, Font of Hope", "giada")];
const fr = (id: string, name: string, art: string, decks: any[]) => ({ publicId: id, displayName: named(name), art: `art/${art}.jpg`, decks, start: decks[0].deckId });
export const friends: any[] = [
  fr("p1", "Colin", "face-rootha", [d("c1", named("Zimone Combo"), "Zimone, Infinite Analyst", "zimone"), d("c2", named("Rootha Storm"), "Rootha, Mercurial Artist", "rootha")]),
  fr("p2", "Peter", "face-ghalta", [d("e1", named("Ashling Elementals"), "Ashling, the Limitless", "ashling"), d("e2", named("Dina Drain"), "Dina, Soul Steeper", "dina")]),
];
export const initial: any[] = [{ kind: "you", deck: "d1" }, { kind: "friend", publicId: "p1", deck: "c1" }, { kind: "friend", publicId: "p2", deck: "e1" }, { kind: "guest", key: "guest-1", name: "Sam" }];
const s = (seat: number, you: boolean, name: any, k: any) => ({ seat, you, name, art: k?.artCropUri ?? null, partnerArt: null, commander: k?.commanderName ?? "", partner: null, deck: k?.name ?? null, ...(k ? {} : { guest: true }) });
export const seats = (a = 0, b = 0, c = 0): any[] => [s(1, true, "You", mine[a]), s(2, false, named("Colin"), friends[0].decks[b]), s(3, false, named("Peter"), friends[1].decks[c]), s(4, false, "Sam", null)];
