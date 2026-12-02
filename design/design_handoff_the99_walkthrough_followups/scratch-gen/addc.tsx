import { G, app, both, done, NEW, img } from "./fx";
import { CollectionPlaceHead } from "../src/components/collection/collection-place-head";
import { ProxyListView } from "../src/components/decks/proxy-list-view";
import { AddCardsSheet } from "../src/components/collection/add-cards-sheet";
const pr = (set: string, setName: string, n: string, year: string, own = 0): any => ({ scryfallId: `${set}-${n}`, setCode: set, setName, collectorNumber: n, releasedAt: `${year}-01-01`,
  imageUri: `art/p-${set}-${n}.jpg`, flavorName: null, finishes: ["nonfoil", "foil"], owned: own ? { nonfoil: own } : {} });
const SOL = [pr("fdc", "Foundations Jumpstart", "286", "2024", 2), pr("sld", "Secret Lair Drop", "2783", "2024"), pr("slz", "Secret Lair x Fallout", "356", "2024"), pr("sld", "Secret Lair Drop", "2132", "2023"),
  pr("trc", "Tarkir Dragonstorm Commander", "499", "2025"), pr("frc", "Final Fantasy Commander", "21", "2025"), pr("slz", "Secret Lair Showdown", "235", "2023"), pr("slz", "Secret Lair Showdown", "114", "2023")];
const SKULL = { scryfallId: "dst-140", setCode: "dst", setName: "Darksteel", collectorNumber: "140", releasedAt: "2004-02-06", imageUri: img("Skullclamp"), flavorName: null, finishes: ["nonfoil", "foil"], owned: {} };
G.__EAGER = true;
G.__ADD = [
  { id: "l2", oracleId: "o-sol", name: "Sol Ring", imageUri: img("Sol Ring"), choices: SOL, printing: null, finish: "nonfoil", quantity: 1 },
  { id: "l1", oracleId: "o-skull", name: "Skullclamp", imageUri: img("Skullclamp"), choices: [SKULL], printing: SKULL, finish: "nonfoil", quantity: 1 },
];
G.__ADDPICK = "l2";
const page = () => (<>
  <CollectionPlaceHead stats={{ totalCards: 1873, uniqueCards: 1204 }} lastUpdatedLabel="today" editEnabled historyHasEntries wishlistEnabled />
  <div className="flex flex-col"><ProxyListView rows={[]} newestAsOf={NEW} hasDecks hasCollection /></div>
  <AddCardsSheet mode="add" onClose={() => {}} totalCards={1873} />
</>);
both("ADD", "/collection/proxies", page, { d: { vh: 1000 }, p: { vh: 1100 } });
G.__ADDPICK = undefined;
G.__ADD = [G.__ADD[1]];
G.__ADDREM = { line: { id: "l2", oracleId: "o-sol", name: "Sol Ring", imageUri: img("Sol Ring"), choices: SOL, printing: null, finish: "nonfoil", quantity: 1 }, at: 0 };
both("ADDU", "/collection/proxies", page, { d: { vh: 1000 }, p: { vh: 1100 } });
G.__ADDREM = undefined;
done();
