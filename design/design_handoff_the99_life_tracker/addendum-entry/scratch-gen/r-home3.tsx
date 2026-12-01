import { writeFileSync } from "node:fs";
import { home } from "./fix";
const G = globalThis as any;
const out = (n: string, h: string) => writeFileSync(`dz/frames/${n}.html`, h);
const HELD = { players: 4, round: 6, length: "48 min", turn: "Colin", art: ["art/a-ashling.jpg"] };
const set = (o: any) => { G.__TRACKER = o.t ?? true; G.__HELD = o.held ?? null; G.__TVAR = o.v ?? "card"; G.__AFTERLEAD = !!o.after; };
for (const vw of [390, 1300]) {
  set({ t: false }); out(`r3-ship-busy-${vw}`, home({ vw, busy: true, table: false }));
  set({}); out(`r3-card-quiet-${vw}`, home({ vw, busy: false }));
  set({ v: "row" }); out(`r3-row-quiet-${vw}`, home({ vw, busy: false }));
  set({ v: "icon" }); out(`r3-icon-quiet-${vw}`, home({ vw, busy: false }));
  set({}); out(`r3-card-busytop-${vw}`, home({ vw, busy: true, table: false }));
  set({ after: true }); out(`r3-card-busy-${vw}`, home({ vw, busy: true, table: false }));
  set({ v: "row", after: true }); out(`r3-row-busy-${vw}`, home({ vw, busy: true, table: false }));
  set({ held: HELD }); out(`r3-live-busy-${vw}`, home({ vw, busy: true, table: false }));
  set({ v: "icon" }); out(`r3-icon-busy-${vw}`, home({ vw, busy: true, table: false }));
}
set({}); console.log("ok");
