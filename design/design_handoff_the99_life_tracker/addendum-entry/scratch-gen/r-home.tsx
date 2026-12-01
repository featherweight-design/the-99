import { writeFileSync } from "node:fs";
import { home } from "./fix";
const G = globalThis as any;
const out = (n: string, h: string) => writeFileSync(`dz/frames/${n}.html`, h);
const HELD = { players: 4, round: 6, length: "48 min", turn: "Colin", art: ["art/a-ashling.jpg"] };
for (const vw of [390, 1300]) {
  G.__TRACKER = false; out(`h-ship-${vw}`, home({ vw, busy: false }));
  G.__TRACKER = true; G.__HELD = null; out(`h-idle-${vw}`, home({ vw, busy: false }));
  G.__HELD = HELD; out(`h-live-${vw}`, home({ vw, busy: false }));
  G.__HELD = null; out(`h-table-${vw}`, home({ vw, busy: false, table: true }));
}
console.log("ok");
