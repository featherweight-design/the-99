import { G, app, done } from "./fx";
import { SYN, READ, sh } from "./lb";
// R2: the Analyze press on a phone, before and after, at the scroll the reader pressed from.
const P = (id: string, js?: string, scroll?: number) => app(id, "phone", "/decks/d1", sh, { vh: 844, scroll, js });
const D = (id: string, scroll: number) => app(id, "desk", "/decks/d1", sh, { vh: 1000, scroll });
G.__PROFILE = { kind: "idle" }; P("FA-phone", undefined, 850); D("FA-desk", 430);
G.__PROFILE = { kind: "loading", held: null }; G.__HOLD = "reading";
P("FB-phone", undefined, 850);                       // same scroll after the swap
P("FC-phone", "window.scrollTo(0, document.querySelector('[role=tablist]').getBoundingClientRect().top + scrollY - 8)");
D("FC-desk", 430);
G.__HOLD = undefined; G.__PROFILE = undefined;
done();
