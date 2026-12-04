// Cards you might add R1: Tuning boards (Proposed cuts, Suggested changes).
import { G, both, app, done, slug } from "./fx";
import { shellFor } from "./deckshell";
import { deckAt } from "./fxz";
import { MaybeToast } from "../src/components/decks/maybe-box";
import { maybeCopy as mc } from "../src/lib/copy/maybe";
const Z = { commanderIdentity: ["G", "U"] };
const img = (n: string) => `art/c-${slug(n)}.jpg`;
const AT = (sel: string, off: number) => `{const e=document.querySelector('${sel}'); if(e) window.scrollTo(0, e.getBoundingClientRect().top+scrollY-${off});}`;
const OVERBAR = "{const b=document.querySelector('[data-sc-bar]'); const t=document.querySelector('[data-toast=inline]'); if(b&&t&&innerWidth<768) t.parentElement.parentElement.style.bottom=(innerHeight-b.getBoundingClientRect().top+10)+'px';}";
const FOOT = "document.documentElement.style.setProperty('--deck-foot-h', (document.querySelector('[data-testid=quick-add-dock]')?.getBoundingClientRect().height ?? 0) + 'px');";
const CUTS: any = { run: null, items: [], itemsReport: null, lastOkFingerprint: null, lastOkAt: null, modelVersionMoved: false,
  allowance: { used: 1, limit: 5, reopensAt: null, nextAt: new Date("2026-12-05T02:01:00Z") }, review: null, total: 103, bodySize: 99, over: 3,
  commander: "Zimone, All-Questioning", allLocked: false, lockedCount: 0, keyCount: 6, declaredBracket: 3, edhrecDecks: 4812, thin: false,
  rows: [], chips: { medianPct: 46, flagCounts: {}, declared: 3 }, resultCurrent: true, asked: 3 };
const NAMED = [["Moonmist", "Instant", "A fog in a deck with no combat plan to protect: it buys a turn the deck doesn't need."],
  ["Cemetery Prowler", "Creature — Wolf", "Exiles from graveyards for a discount the deck's lands rarely use."],
  ["Polyraptor", "Creature — Dinosaur", "Eight mana for a payoff that needs Enrage enablers the deck doesn't run."],
  ["Mystical Tutor", "Instant", "Finds an instant or sorcery, and the deck's best ones are already redundant."]];
const it = (n: string, t: string, why: string, i: number, verdict: string, sent = false): any => ({ id: "c" + i, cutOracleId: "o-" + slug(n), cutName: n, cutTypeLine: t, cutImageUri: img(n), reason: why,
  evidence: [{ kind: "inclusion", pct: 4 + i }], position: i, verdict, inDeck: verdict === "pending", quantityBefore: verdict === "pending" ? null : 1, quantityNow: verdict === "pending" ? 1 : 0, __sent: sent });
const RUN = { id: "r1", status: "ok", errorClass: null, createdAt: new Date("2026-12-04T14:00:00Z"), droppedCount: 0 };
const ONLY = process.argv[2] ?? "";
G.__TOOL = "cuts";
// T1: Proposed cuts, every row offers Send
G.__CUTS = { ...CUTS, run: RUN, lastOkAt: RUN.createdAt, lastOkFingerprint: "f", items: NAMED.slice(0, 3).map(([n, t, w], i) => it(n, t, w, i, "pending")) };
both("CUT", "/decks/d1", () => shellFor({ initialView: "tuning", deck: deckAt(103), ...Z }), { d: { vh: 1000, js: AT("article", 260) }, p: { js: AT("article", 120) } });
// T2: after Send: the answered row and the receipt
G.__CUTS = { ...CUTS, total: 102, over: 2, run: RUN, lastOkAt: RUN.createdAt, lastOkFingerprint: "f", items: NAMED.slice(0, 3).map(([n, t, w], i) => it(n, t, w, i, i === 0 ? "accepted" : "pending", i === 0)) };
both("CUTS", "/decks/d1", () => <>{shellFor({ initialView: "tuning", deck: deckAt(102), ...Z })}<MaybeToast staticStack title={mc.toast.movedOut("Moonmist")} detail={mc.toast.movedOutDetail} onUndo={() => {}} onDone={() => {}} /></>, { d: { vh: 1000, js: AT("[data-testid=answered-sent]", 260) + FOOT }, p: { js: AT("[data-testid=answered-sent]", 120) + FOOT } });
G.__CUTS = undefined; G.__TOOL = undefined;

// Suggested changes v2 results: one line each side offers Send; then each side sent.
import { v2Line } from "../src/lib/tuning/v2/results-fixture";
const RUN2 = "33333333-3333-4333-8333-333333333333";
const ask = { runId: RUN2, requestedCount: 2, units: 1, request: "More ways to protect the combo.", bracket: { choice: "keep" as const, target: 3 }, restrictions: null };
const L = (id: string, side: "add" | "cut", name: string, type: string, why: string, ev: any[], extra: any = {}) => v2Line(id, side, { cardName: name, cardOracleId: "o-" + slug(name), cardTypeLine: type,
  cardImageUri: img(name), rationale: why, evidence: ev, typeGroup: type.includes("Creature") ? "Creatures" : "Instants", role: "other", ...extra });
const LINES = (sentAdd: boolean, sentCut: boolean) => [
  L("a0", "add", "Counterspell", "Instant", "Two blue mana answers anything aimed at Zimone's board on the turn it matters.", [{ kind: "request", value: "protect the combo" }, { kind: "edhrec", value: "61% of Zimone decks" }], { __sent: sentAdd }),
  L("a1", "add", "Swan Song", "Instant", "A one-mana answer to the removal that stops the combo.", [{ kind: "edhrec", value: "44% of Zimone decks" }]),
  L("c0", "cut", "Moonmist", "Instant", "A fog in a deck with no combat plan to protect.", [{ kind: "edhrec", value: "2% of Zimone decks" }], { __sent: sentCut }),
  L("c1", "cut", "Cemetery Prowler", "Creature — Wolf", "Graveyard exile the deck's lands rarely pay off.", [{ kind: "edhrec", value: "3% of Zimone decks" }]),
];
const TS = (lines: any[]): any => ({ run: { id: RUN2, status: "ok", errorClass: null, createdAt: new Date("2026-12-04T14:00:00Z"), droppedCount: 0, requestedCount: 2 },
  items: lines, itemsAsk: ask, itemsValidationReport: null, lastOkFingerprint: "fp", lastOkAt: new Date("2026-12-04T14:00:00Z"), stale: false, modelVersionMoved: false, retired: null,
  allowance: { used: 1, limit: 5, reopensAt: null, nextAt: null }, gameCount: 3, newestPriceAsOf: null });
G.__TOOL = "suggested"; G.__PERMITS = [3];
G.__TSTATE = TS(LINES(false, false));
both("SC", "/decks/d1", () => shellFor({ initialView: "tuning", deck: deckAt(99), suggestedChangesV2: true, ...Z }), { d: { vh: 1000, js: AT("[data-sc-side=add]", 200) }, p: { js: AT("[data-sc-line=add]", 90) } });
G.__TSTATE = TS(LINES(true, false));
both("SCA", "/decks/d1", () => <>{shellFor({ initialView: "tuning", deck: deckAt(99), suggestedChangesV2: true, ...Z })}<MaybeToast staticStack title={mc.toast.parked("Counterspell")} detail={mc.toast.parkedDetail} onUndo={() => {}} onDone={() => {}} /></>, { d: { vh: 1000, js: AT("[data-sc-side=add]", 200) + FOOT }, p: { js: AT("[data-sc-line=add]", 90) + FOOT + OVERBAR } });
G.__TSTATE = TS(LINES(false, true));
app("SCC-desk", "desk", "/decks/d1", () => <>{shellFor({ initialView: "tuning", deck: deckAt(98), suggestedChangesV2: true, ...Z })}<MaybeToast staticStack title={mc.toast.movedOut("Moonmist")} detail={mc.toast.movedOutDetail} onUndo={() => {}} onDone={() => {}} /></>, { vh: 1000, js: AT("[data-sc-side=add]", 200) + FOOT });
G.__HALF = "cut";
app("SCC-phone", "phone", "/decks/d1", () => <>{shellFor({ initialView: "tuning", deck: deckAt(98), suggestedChangesV2: true, ...Z })}<MaybeToast staticStack title={mc.toast.movedOut("Moonmist")} detail={mc.toast.movedOutDetail} onUndo={() => {}} onDone={() => {}} /></>, { js: AT("[data-sc-line=cut]", 90) + FOOT + OVERBAR });
G.__HALF = undefined;
G.__TSTATE = undefined; G.__TOOL = undefined; G.__PERMITS = undefined;
done();
