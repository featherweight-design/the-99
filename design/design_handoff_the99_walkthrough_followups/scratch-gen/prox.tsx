import { G, both, done, NEW, img } from "./fx";
import { CollectionPlaceHead } from "../src/components/collection/collection-place-head";
import { ProxyListView } from "../src/components/decks/proxy-list-view";
const D1 = { id: "d1", name: "Goblin Mob Rules" }, D2 = { id: "d2", name: "Forge of Purphoros" }, D3 = { id: "d3", name: "Kingpin Tokens" }, D4 = { id: "d4", name: "Purphoros Burn" };
const p = (c: number | null) => (c === null ? null : { cents: c, foilCents: null, etchedCents: null, asOf: NEW });
const r = (name: string, typeLine: string, manaCost: string | null, cmc: number, setCode: string, rarity: string, decks: any[], cents: number | null, commander = false): any =>
  ({ oracleId: "o-" + name, name, typeLine, manaCost, cmc, imageUri: img(name), setCode, rarity, decks, commander, price: p(cents) });
const ROWS = [
  r("Jeska's Will", "Sorcery", "{2}{R}", 3, "cmr", "rare", [D1, D2], 1260),
  r("Purphoros, God of the Forge", "Legendary Enchantment Creature — God", "{3}{R}", 4, "ths", "mythic", [D2], 1890, true),
  r("Shared Animosity", "Enchantment", "{2}{R}", 3, "mor", "rare", [D1, D3], 640),
  r("Krenko, Tin Street Kingpin", "Legendary Creature — Goblin", "{2}{R}", 3, "war", "rare", [D3], 220, true),
  r("Legion Warboss", "Creature — Goblin Soldier", "{2}{R}", 3, "grn", "rare", [D1], 450),
  r("Blasphemous Act", "Sorcery", "{8}{R}", 9, "isd", "rare", [D2], 380),
  r("Skullclamp", "Artifact — Equipment", "{1}", 1, "dst", "uncommon", [D1, D3], 220),
  r("Thornbite Staff", "Kindred Artifact — Shaman Equipment", "{2}", 2, "lrw", "uncommon", [D1], 1150),
  r("Sol Ring", "Artifact", "{1}", 1, "c21", "uncommon", [D1, D2, D3, D4], 150),
];
const page = () => (<>
  <CollectionPlaceHead stats={{ totalCards: 1873, uniqueCards: 1204 }} lastUpdatedLabel="today" editEnabled historyHasEntries wishlistEnabled />
  <div className="flex flex-col"><ProxyListView rows={ROWS} newestAsOf={NEW} hasDecks hasCollection /></div>
</>);
both("PRX", "/collection/proxies", page, { d: { vh: 1000 }, p: { vh: 1400 } });
G.__LS = { "the99:proxy-view": "card" };
both("PRXT", "/collection/proxies", page, { d: { vh: 1000 }, p: { vh: 1400 } });
G.__LS = undefined;
done();
