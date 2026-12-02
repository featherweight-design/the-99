import { G, both, done, DECK, img } from "./fx";
import { shellFor } from "./deckshell";
import { GotItReceipt } from "../src/components/decks/got-it-receipt";
import { DECK_STACK_CLASS } from "../src/components/decks/deck-toast-stack";
G.__STACK = DECK_STACK_CLASS;
const facts: any = { tookCopy: [], stillNeeds: 0, went: { held: [{ deckId: "d1", deckName: DECK.name, copies: 1 }], soft: [] }, chooser: null };
const written: any = { entryId: "e1", facts, quantity: 1, setCode: "lrw", collectorNumber: "264", finish: "nonfoil" };
const host = { start() {}, end() {}, failedAway() {} };
let after = false; try { require.resolve("../src/components/decks/tool-done"); after = !!require("../src/components/collection/edit-toast-frame").ToastFrame.toString().includes("modal"); } catch {}
const page = () => (<>
  {shellFor({ initialBody: "shopping" })}
  <GotItReceipt deckId="d1" oracleId="o-thornbite" cardName="Thornbite Staff" written={written} host={host} onExpire={() => {}}
    {...(after ? { placement: "modal", art: img("Thornbite Staff") } : {})} />
</>);
G.__EAGER = true;
both("GOT", "/decks/d1", page, { d: { scroll: 700 }, p: { scroll: 1250 } });
G.__EAGER = undefined;
done();
