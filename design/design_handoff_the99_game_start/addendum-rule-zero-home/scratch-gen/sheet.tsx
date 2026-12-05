import { createRoot } from "react-dom/client";
import { WhoSheet } from "../src/components/tracker/who-sheet";
import { named } from "../src/lib/person-name/mint";
const d = (id: string, name: any, cmd: string, art: string) => ({ deckId: id, name, commanderName: cmd, artCropUri: `art/${art}.jpg` });
const mine = [d("d1", "Ghalta Stompy", "Ghalta, Primal Hunger", "ghalta-stompy"), d("d2", "Sai Thopters", "Sai, Master Thopterist", "sai")];
const fr = (id: string, name: string, art: string, decks: any[]) => ({ publicId: id, displayName: named(name), art: `art/${art}.jpg`, decks, start: decks[0]?.deckId ?? null });
const friends = [
  fr("p1", "Colin", "face-zimone", [d("c1", named("Zimone Combo"), "Zimone, Infinite Analyst", "zimone-combo")]),
  fr("p2", "Peter", "face-ghalta", [d("e1", named("Ashling Elementals"), "Ashling, the Limitless", "ashling-elementals")]),
  fr("p3", "Max", "face-giada", [d("m1", named("Gisa Zombies"), "Ghoulcaller Gisa", "gisa-zombies")]),
];
const initial: any[] = [{ kind: "you", deck: "d1" }, { kind: "friend", publicId: "p1", deck: "c1" }, { kind: "friend", publicId: "p2", deck: "e1" }, { kind: "friend", publicId: "p3", deck: "m1" }, { kind: "guest", key: "guest-1", name: "Sam Ortiz" }];
createRoot(document.getElementById("root")!).render(
  <WhoSheet decks={mine} start="d1" ownArt="art/face-sai.jpg" friends={friends as any} initial={initial} onClose={() => {}} onDone={async () => "done"} />
);
