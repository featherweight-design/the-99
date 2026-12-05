import { createRoot } from "react-dom/client";
import { NavRail, TabBar, MobileHeader } from "../src/components/shell/nav";
import { CardSearchContext } from "../src/components/card-search/card-search";
import { HelpContext } from "../src/components/help/help-root";
import { TableBody } from "../src/components/rule-zero/table-body";
import { TABLES } from "../src/lib/social/rule-zero-fixtures";
import { named } from "../src/lib/person-name/mint";
const W = window as any;
const ART: Record<string, string> = { "ghalta-stompy": "ghalta-stompy", "zimone-combo": "zimone-combo", "ashling-elementals": "ashling-elementals", "gisa-zombies": "gisa-zombies", "sai-thopters": "sai", "giada-angels": "giada" };
function fixArt(v: any) {
  for (const s of v.seats) if (s.deck) { const m = /art\/(.*)\.jpg$/.exec(s.deck.commander.artCropUri); if (m) s.deck.commander.artCropUri = `art/${ART[m[1]] ?? m[1]}.jpg`; }
  return v;
}
const base = structuredClone ? null : null;
// Hugh's friends table from Home: You (Ghalta), Colin (Zimone, flagged above), Peter (Ashling), guest Sam.
const pick = W.__T ?? "T2";
const v: any = fixArt({ ...(TABLES as any)[pick] });
v.podName = null; v.setByYou = true; v.setBy = named("Hugh"); v.closesAt = new Date(Date.now() + 7 * 3600_000);
if (W.__DROP) v.seats = v.seats.filter((s: any) => !W.__DROP.includes(s.displayName?.toString?.() ?? ""));
if (W.__SEATS) v.seats = v.seats.filter((_: any, i: number) => W.__SEATS.includes(i));
for (const s of v.seats) { s.podOwner = false; if (!s.you && s.publicId === null) s.publicId = 'pub-' + String(s.seat); }
const guests = W.__GUESTS ?? [{ key: "guest-1", name: "Sam Ortiz" }];
const door: any = { adminDoor: false, adminEnv: null, credits: null, face: null, badges: undefined };
const cs: any = { isOpen: false, veiled: false, query: "", setQuery() {}, phase: "idle", searching: false, online: true, list: [], active: -1, busy: false, listboxId: "cs", inputRef: { current: null }, placeBody() {}, canAdd: false, onFieldKey() {}, escape() {}, onClear() {}, pick() {}, retry() {}, closeSearch() {}, warmSearch() {}, openSearch() {}, openSearchWith() {}, warmStarters() {}, toolCount: 0, starters: [], anchor: null };
createRoot(document.getElementById("root")!).render(
  <HelpContext.Provider value={{ go() {} } as any}><CardSearchContext.Provider value={cs}>
    <div className="flex min-h-dvh flex-1">
      <NavRail locked={false} theme="amonkhet" {...door} />
      <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
        <MobileHeader theme="amonkhet" installed={false} {...door} />
        <main className="flex min-w-0 flex-1 flex-col"><div className="flex w-full flex-1 flex-col">
          <TableBody view={v} now={new Date()} guests={guests} fromHome={W.__HOME !== false} onClose={async () => true} />
        </div></main>
      </div>
      <TabBar locked={false} {...door} />
    </div>
  </CardSearchContext.Provider></HelpContext.Provider>
);
