import { app, done, G, CARDS, DECK } from "./fx";
import { shellFor } from "./deckshell";
const autoDeck = { ...DECK, cards: CARDS.map((c: any, i: number) => ({ ...c, auto: i < 12 && c.quantity === 1 })) };
const NOTE = "1 of these differs from v10";
const JS = "(()=>{const e=document.querySelector(\"[data-toolbar-group]\");window.scrollTo(0,e.getBoundingClientRect().top+scrollY-150)})()";
const set = (o: any) => () => { G.__DRAFT = o.note ?? null; G.__PC = o.note ? new Map([["o-polyraptor", { kind: "add" }]]) : null; G.__ASK = !!o.ask; G.__LOCK = !!o.lock; return shellFor({ deck: autoDeck }); };
for (const w of [994, 880, 814, 813, 768]) app(`TB-${w}`, "desk", "/decks/d1", set({ note: NOTE }), { vh: 640, w, js: JS } as any);
for (const w of [767, 700, 640]) app(`TB-${w}`, "phone", "/decks/d1", set({ note: NOTE }), { vh: 640, w, js: JS } as any);
for (const w of [768, 814]) {
  app(`TB-${w}-ask`, "desk", "/decks/d1", set({ note: NOTE, ask: true }), { vh: 640, w, js: JS } as any);
  app(`TB-${w}-lock`, "desk", "/decks/d1", set({ note: NOTE, lock: true }), { vh: 640, w, js: JS } as any);
}
app(`TB-640-ask`, "phone", "/decks/d1", set({ note: NOTE, ask: true }), { vh: 640, w: 640, js: JS } as any);
done();
