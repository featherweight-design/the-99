import { G, both, done } from "./fx";
import "./ana-setup";
import { shellFor } from "./deckshell";
import { DECK } from "./fx";
G.__PROVOPEN = true;
both("PV", "/decks/d1", () => shellFor({ initialView: "analysis", deck: (G as any).__FULL }), { d: { vh: 1000, scroll: 430 }, p: { vh: 844, scroll: 380 } });
done();
