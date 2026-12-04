import { G, both, done } from "./fx";
import { SYN, READ, sh } from "./lb";
import { MomentBubble } from "../src/components/moments/moment-bubble";
import { momentsCopy } from "../src/lib/copy/moments";

const fake: any = { closest: () => null, contains: () => false };
G.__SPOT = { top: 0, left: 0, width: 300, side: "below", nib: 150 };
const bub = () => <MomentBubble id="mb" anchor={fake} copy={momentsCopy.suggestedChanges} onDismiss={() => {}} />;
const place = `(() => { const a = document.querySelector('#tab-tuning'); const b = document.querySelector('[data-moment-bubble]'); if (!a || !b) return;
  a.setAttribute('data-moment-halo',''); const r = a.getBoundingClientRect(); const phone = innerWidth < 768; const w = phone ? Math.min(358, innerWidth - 32) : 300;
  b.style.width = w + 'px'; const cx = (r.left + r.right) / 2; const left = Math.max(16, Math.min(cx - w / 2, innerWidth - 16 - w));
  const op = (b.offsetParent || document.body).getBoundingClientRect(); b.style.top = (r.bottom + 10 - op.top) + 'px'; b.style.left = (left - op.left) + 'px'; b.style.visibility = 'visible';
  const nib = b.querySelector('span'); nib.style.left = (cx - left - 5) + 'px'; })()`;
const withBubble = (dev: any) => <>{sh()}{bub()}</>;
export function moments() {
  const o = (js: string | undefined, sd: number, sp: number) => ({ d: { vh: 1000, scroll: sd, js }, p: { vh: 844, scroll: sp, js } });
  G.__SYN = SYN; G.__PROFILE = { kind: "idle" }; G.__GATE = "loader"; both("ML", "/decks/d1", sh, o(undefined, 440, 560)); G.__GATE = undefined;
  G.__PROFILE = { kind: "ready", ...READ }; both("MS", "/decks/d1", withBubble, o(place, 440, 560));
  G.__SYN = undefined; G.__PROFILE = { kind: "failed", held: null }; both("MF", "/decks/d1", withBubble, o(place, 440, 560));
  G.__PROFILE = undefined;
}
moments(); done();
