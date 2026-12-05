import { createRoot } from "react-dom/client";
import { WhoSheet } from "../src/components/tracker/who-sheet";
import { named } from "../src/lib/person-name/mint";
const d = (id: string, name: any, cmd: string, art: string) => ({ deckId: id, name, commanderName: cmd, artCropUri: `art/${art}.jpg` });
const mine = [d("d1", "Calling All Angels", "Giada, Font of Hope", "giada")];
const POOL: [string, string, string][] = [["Gisa Zombies", "Ghoulcaller Gisa", "gisa-zombies"], ["Zimone Combo", "Zimone, Infinite Analyst", "zimone-combo"], ["Stompy Ghalta", "Ghalta, Primal Hunger", "ghalta-stompy"], ["Thopter Shop", "Sai, Master Thopterist", "sai"], ["Ashling Elementals", "Ashling, the Limitless", "ashling-elementals"], ["Angels Rising", "Giada, Font of Hope", "giada"]];
const many = Array.from({ length: 17 }, (_, i) => { const [n, c, a] = POOL[i % POOL.length]; return d(`c${i}`, named(i < POOL.length ? n : `${n} ${Math.floor(i / POOL.length) + 1}`), c, a); });
const fr = (id: string, name: string, art: string, decks: any[]) => ({ publicId: id, displayName: named(name), art: `art/${art}.jpg`, decks, start: decks[0]?.deckId ?? null });
const friends = [fr("p1", "Colin", "face-zimone", many), fr("p2", "Peter", "face-ghalta", [d("e1", named("Ashling Elementals"), "Ashling, the Limitless", "ashling-elementals")])];
const initial: any[] = [{ kind: "you", deck: null }, { kind: "friend", publicId: "p1", deck: "c0" }, { kind: "friend", publicId: "p2", deck: "e1" }];
createRoot(document.getElementById("root")!).render(
  <WhoSheet decks={mine} start={null} ownArt="art/face-sai.jpg" friends={friends as any} initial={initial} onClose={() => {}} onDone={async () => "done"} />
);
