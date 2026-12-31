import * as React from "react"; import { createRoot } from "react-dom/client"; import { flushSync } from "react-dom";
import { TradeSheetHost, useTradeSheet } from "./w/src/components/social/trade-sheet-host";
import { CardDetailProvider } from "./w/src/components/cards/card-detail-provider";
import { named } from "./w/src/lib/person-name/mint";
import { TradeRows } from "./w/src/components/social/trade-rows";
import { DeckBox, DeckBoxBand } from "./w/src/components/decks/deck-box";
import { useTradeConfirm, TradeConfirmHost } from "./w/src/components/social/trade-confirm";
import CARDS from "./cards.json";
const { k } = (window as any).FIX; const never = () => new Promise(() => {});
const COLIN = { publicId: "p-colin", displayName: named("Colin"), commander: { oracleId: "g", name: "Gishath, Sun's Avatar", artCropUri: "/c/gishath-art.jpg" } } as any;
const by = (a: any, b: any) => a.name.localeCompare(b.name);
const small = k.startsWith("small"); const Y = (CARDS as any).yours.slice(0, small ? 3 : 7), T = small ? (CARDS as any).theirs.slice(2, 6) : (CARDS as any).theirs;
const F = (CARDS as any).itb[1];
for (const s of ["yours", "theirs"]) for (const c of (CARDS as any)[s]) if (c.oracleId === "itthatbetrays") { c.imageUri = F.imageUri; c.print = F; c.cents = F.cents; }
for (const c of (CARDS as any).theirs) if (c.oracleId === "bittertriumph" && k.startsWith("looka")) c.another = true;
const yours = [...Y].sort(by), theirs = [...T].sort(by);
const prices = { store: "manapool", cents: Object.fromEntries([...(CARDS as any).yours, ...(CARDS as any).theirs].map((c: any) => [c.oracleId, c.cents])), dated: { when: "Wednesday", behind: false } } as any;
const state = k === "lookmine" ? "lookYours" : k.startsWith("look") ? "look" : k.startsWith("offer") ? "theirs" : "accepted", at = new Date("2026-12-29T18:00:00Z");
const VIEW = { id: "t1", friend: COLIN, state, status: state !== "accepted" ? "open" : "accepted", round: 1, offeredAt: at.toISOString(), previousAt: null, tradedAt: null, markedAt: null, confirmed: false, createdAt: at, daysLeft: 12, cards: { theirs, yours, previous: null }, gone: k === "lookmine" ? ["hemosymbicmite"] : k.startsWith("look") ? ["bittertriumph"] : [], fromRequestId: null, can: { accept: true, decline: true, counter: true, mark: true, rescind: true } as any, prices };
const ROW = { id: "t1", friend: COLIN, row: { state: state === "theirs" ? "offer" : state, waitsOnYou: true, byYou: false }, status: VIEW.status, theirs: theirs.map((x: any) => x.name), yours: yours.map((x: any) => x.name), theirImage: null, yourImage: null, goneName: null, daysLeft: 12, createdAt: at, confirmed: false, tradedAt: null, at } as any;
const withPrints = (c: any) => c.oracleId === "bittertriumph" && k.startsWith("look") ? { ...c, prints: (CARDS as any).bt } : c.oracleId === "itthatbetrays" ? { ...c, imageUri: "/c/itb-roe7.jpg", prints: (CARDS as any).itb } : { ...c, prints: [{ ...c.print, key: c.oracleId, imageUri: c.imageUri, cents: c.cents }] };
const line = (c: any) => ({ ...withPrints(c), spare: 1, committed: 0, committedToReader: 0, onWishlist: false, deckNeed: 0, deckNames: [], decks: [] });
const SHEET = { friend: COLIN, held: false, sharing: true, theirSpares: (CARDS as any).theirs.map(line), decks: [], yours: (CARDS as any).yours.map(line), offered: {}, promised: {}, asked: {}, prices };
(globalThis as any).__act = { openTradeAction: k.startsWith("load") ? never : async () => VIEW, openTradeSheetAction: k.startsWith("load") ? never : async () => SHEET };
function Go() { const h: any = useTradeSheet(); return <button id="go" onClick={() => h.open(COLIN, k.startsWith("draft") || k.startsWith("p") ? { kind: "new" } : { kind: "trade", id: "t1", row: ROW })}>go</button>; }
const isRows = k.startsWith("rows"), isConf = k.startsWith("conf");
const R = (o: any) => ({ ...ROW, theirImage: theirs[0].imageUri, yourImage: yours[0].imageUri, ...o });
const RT = [R({}), R({ id: "t2", theirImage: (CARDS as any).theirs[4].imageUri, yourImage: (CARDS as any).yours[2].imageUri, theirs: ["Topiary Stomper", "Cultivate"], yours: ["Pinnacle Emissary"], status: "open", row: { state: "offer", waitsOnYou: true, byYou: false } })];
function Conf() { const c = useTradeConfirm(); return <button id="go" onClick={() => c!.open({ tradeId: "t1", friend: COLIN.displayName, day: "Dec 30" })}>go</button>; }
const pl = (sign: string) => (c: any) => ({ sign, oracleId: c.oracleId, setCode: c.print.setCode, collectorNumber: c.print.number, finish: c.print.finish, prints: c.oracleId === "itthatbetrays" ? (CARDS as any).itb : sign === "add" ? (CARDS as any).stp : undefined, name: c.name, setName: c.print.setName, image: c.imageUri });
(globalThis as any).__act.previewConfirmAction = async () => ({ ok: true, add: (CARDS as any).theirs.slice(1, 7).map(pl("add")), remove: (CARDS as any).yours.map(pl("remove")), skipped: [] });
flushSync(() => createRoot(document.getElementById("root")!).render(<CardDetailProvider fetchCard={never as any}>{isRows ? <div role="dialog" style={{ margin: "40px auto", maxWidth: 760 }}><button id="go" style={{ position: "fixed" }}>.</button><DeckBox><DeckBoxBand title="Trades" /><TradeRows rows={RT} now={new Date("2026-12-30T18:00:00Z")} onOpen={() => {}} /></DeckBox></div> : isConf ? <TradeConfirmHost><Conf /></TradeConfirmHost> : <TradeSheetHost><Go /></TradeSheetHost>}</CardDetailProvider>));
(window as any).__ready = true;
