import * as React from "react";
import { createRoot } from "react-dom/client";
import { FilterBar } from "@/components/collection/filter-bar";
import { FilterRack } from "@/components/commanders/rack/filter-rack";
import { defaultParams } from "@/lib/commanders/lane-params";
import { DecksView } from "@/components/decks/decks-view";
import { PreconListView } from "@/components/decks/precons/precon-list-view";
import { PreconPickView } from "@/components/decks/precons/precon-pick-view";
import { SetGridView } from "@/components/sets/set-grid-view";
import { placeCells } from "@/lib/sets/completion";
import { SparesChassis } from "@/components/social/spares-chassis";
import { NO_SPARE_FILTERS } from "@/lib/social/spare-browse";
import { IntakeForm } from "@/components/intake/intake-form";
import { parseLiveParams } from "@/lib/intake/params";
import { collectionChips } from "@/lib/collection/chips";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";

const FIX: any = (window as any).FIX;
const COLORS: string[] = FIX.colors ?? [];
const DEAD: boolean = !!FIX.dead;

const TYPES: [string, number][] = [["Creature", 1284], ["Instant", 342], ["Sorcery", 288], ["Artifact", 405], ["Enchantment", 217], ["Planeswalker", 18], ["Land", 611]];
const AVAIL: [any, string, number][] = [["free", "In no deck", 2210], ["soft", "In a draft", 96], ["hard", "In a deck", 488], ["over", "Over-committed", 7]];
const COUNTS: Record<string, number> = { W: 612, U: 588, B: 640, R: 571, G: 655, C: 734 };

function Collection() {
  const [filters, setFilters] = React.useState<any>({ search: "", colors: COLORS, match: "contains", types: FIX.types ?? [], setCodes: [], availability: [] });
  const named = (xs: string[]) => xs.map((x) => ({ code: x, label: x }));
  const chips: any[] = collectionChips(filters, { types: named(TYPES.map((t) => t[0])), sets: [], availability: AVAIL.map(([c, l]) => ({ code: c, label: l })) }).map((c: any) => ({ ...c, onRemove() {} }));
  const lit = filters.colors.length > 0;
  const shown = filters.colors[0] === "C" ? 734 : lit ? 612 : 2801;
  return (
    <FilterBar
      colorOptions={["W", "U", "B", "R", "G", "C"].map((c) => ({ code: c, label: c, count: DEAD && c === "C" ? 0 : COUNTS[c], disabled: DEAD && c === "C" }))}
      shown={shown} total={2801} chips={chips} quickWide={null as any} quickPhone={null as any} quickActive={false}
      onClearAll={() => setFilters({ ...filters, colors: [] })} announceId={0} revision="r" warnResult={false}
      resultLine={FIX.wide ? `${shown.toLocaleString()} of 2,801 cards` : `${shown.toLocaleString()} cards`}
      filters={filters} sort={"name" as any} sortDirection={"asc" as any} view={"grid" as any}
      setOptions={[["dsk", "Duskmourn: House of Horror", 186], ["blb", "Bloomburrow", 212]].map(([code, label, count]: any) => ({ code, label, hint: code.toUpperCase(), count, disabled: false, releasedAt: "2024-08-02" }))}
      typeOptions={TYPES.map(([l, n]) => ({ code: l, label: l, count: n, disabled: false }))}
      availabilityOptions={AVAIL.map(([c, l, n]) => ({ code: c, label: l, count: n, disabled: false }))}
      availabilityOk announcement="" onAnnounce={() => {}}
      onFiltersChange={(n) => setFilters(n)} onSortChange={() => {}} onViewChange={() => {}}
    />
  );
}

function Rack() {
  const [params, setParams] = React.useState<any>({ ...defaultParams("discover"), colors: COLORS.map((c) => c.toLowerCase()) });
  const lit = params.colors.length > 0;
  const shown = params.colors[0] === "c" ? 38 : lit ? 412 : 2100;
  const themes = [["tokens", "Tokens", 412], ["counters", "+1/+1 Counters", 288], ["artifacts", "Artifacts", 177]];
  return <div className="px-[16px] pt-[14px] md:px-[22px]"><FilterRack params={params} lane="discover" onChange={(n: any) => setParams({ ...params, ...n })} shown={shown} total={2100} excludedByExactly={null}
    themeOptions={themes.map(([code, label, count]: any) => ({ code, label, count, disabled: false }))} /></div>;
}

const NOW = "2026-12-07T12:00:00.000Z";
const DK = (id: string, name: string, cmd: string, ci: string[], art: string, over: any = {}): any => ({ id, name, commanderName: cmd, commanderColorIdentity: ci, commanderImageUri: null, commanderArtCropUri: `art/${art}.jpg`,
  partnerName: null, partnerColorIdentity: null, folderId: null, folderName: null, statusPill: "Draft", bracket: null, built: 99, ownedCount: 99, toBuyCount: 0, unresolvedCount: 0, pendingChanges: 0, versionNumber: null,
  createdAt: new Date("2026-08-01"), lastPlayedAt: null, lastEditedAt: new Date("2026-11-10"), lastCommittedAt: null, inUseElsewhere: 0, proxiedCount: 0, notice: null, hiddenFromFriends: false, ...over });
function Decks() {
  const list = [
    DK("d1", "Ashen Banner Parade", "Ashling, the Limitless", ["W", "U", "B", "R", "G"], "c-ashling"),
    DK("d2", "Hollow Oak Hours", "Beorn, the Fierce", ["G"], "c-beorn"),
    DK("d3", "Lanternlight Tinkers", "Cayth, Famed Mechanist", ["W", "U"], "c-cayth"),
    ...(DEAD ? [] : [DK("d7", "Dust to Dust", "Brudiclad, Telchor Engineer", [], "c-brudiclad")]),
    DK("d4", "Saltmarsh Reclamation", "Arlinn, the Pack's Hope", ["R", "G"], "c-arlinn"),
  ];
  return <DecksView decks={list} folders={[]} shopping={{ byDeck: new Map(), total: { copies: 0, cents: 0, pricedCopies: 0 } } as any} buildable={9} cards={1284} now={NOW} friendPrefs={{ seeDecks: true, seeUnfinished: false } as any} />;
}

const PR = (f: string, name: string, set: string, date: string, ci: string[], cmd: string): any => ({ fileName: f, name, setCode: set, releaseDate: date, twinName: null, identity: ci, owned: 31, of: 100, unmapped: 0, built: [],
  commanders: [{ oracleId: "o" + f, name: cmd, imageUri: null, imageUriSmall: null, colorIdentity: ci }] });
const PRECONS = [
  PR("p1", "Counter Blitz", "fin", "2025-06-13", ["W", "U"], "Y'shtola, Night's Blessed"),
  PR("p2", "Revival Trance", "fin", "2025-06-13", ["B", "R", "G"], "Terra, Herald of Hope"),
  PR("p3", "Grand Larceny", "otc", "2024-04-19", ["U", "B"], "Gonti, Canny Acquisitor"),
  PR("p4", "Most Wanted", "otc", "2024-04-19", ["W", "B", "R"], "Olivia, Opulent Outlaw"),
];
function Precons() {
  return <PreconListView rows={PRECONS} hasCollection fromNew={false} query="" initial={{ q: "", colours: COLORS, order: null, view: "rows" }} storedView="rows" />;
}
function Pick() {
  return <PreconPickView rows={PRECONS} entry="home" initial={{ q: "", colours: COLORS }} hasCollection />;
}

function Sets() {
  const names = ["Abhorrent Oculus", "Acrobatic Cheerleader", "Altanak, the Thrice-Called", "Appendage Amalgam", "Arabella, Abandoned Doll", "Balemurk Leech", "Bashful Beastie", "Bear Trap", "Beastie Beatdown", "Bedhead Beastie", "Ball of Twine", "Blazemire Verge", "Bleeding Woods", "Boilerbilges Ripper", "Break Down the Door", "Brineborn Cutthroat", "Broodspinner", "Burnout", "Cackling Slasher", "Clammy Prowler", "Clockwork Percussionist", "Cockroach", "Come Back Wrong", "Conductive Machete", "Coordinated Clobbering", "Cracked Skull", "Cryptid Inspector", "Cult Healer", "Cursed Recording", "Cursed Windbreaker"];
  const R = ["common", "uncommon", "rare", "mythic"];
  const ci: string[][] = ["B", "W", "G", "U", "B", "B", "R", "G", "G", "R", "C", "R", "R", "R", "R", "U", "B", "R", "B", "U", "C", "B", "B", "C", "G", "B", "G", "W", "R", "U"].map((c) => (c === "C" ? (DEAD ? ["R"] : []) : [c]));
  const printings = names.map((n, i) => ({ scryfallId: "s" + i, oracleId: "o" + i, collectorNumber: String(i + 1), name: n, imageUriSmall: null, imageUri: null, colorIdentity: ci[i], rarity: R[i % 7 === 0 ? 3 : i % 3], booster: true, isVariant: false }));
  const owned = [1, 2, 5, 7, 8, 10, 11, 12, 14, 16, 17, 19, 20, 22, 25, 28];
  const holdings = owned.map((n) => ({ oracleId: "o" + (n - 1), collectorNumber: String(n), finish: "nonfoil" }));
  return (
    <CardDetailProvider fetchCard={(async () => null) as any}><main className="mx-auto w-full max-w-[1180px] px-[16px] pb-[40px] md:px-[34px]">
      <SetGridView code="dsk" name="Duskmourn: House of Horror" iconSvgUri={null} releasedAt="2024-09-27" ownedFingerprint="" artGeneration={0}
        cells={placeCells(printings as any, holdings as any)} prices={printings.map((p, i) => ({ scryfallId: p.scryfallId, cents: 25 + i * 37, foilCents: null, etchedCents: null, asOf: NOW }))}
        newestAsOf={NOW} baseSetSize={30} staleAsOf={null} {...({} as any)} />
    </main></CardDetailProvider>
  );
}

function Spares() {
  const L = (name: string, ci: string[], type: string, n: number): any => ({ oracleId: "o-" + name, name, imageUri: null, spare: n, onWishlist: false, committed: 0, committedToReader: 0, typeLine: type, colorIdentity: ci, deckNeed: 0, deckNames: [] });
  const lines = [L("Sol Ring", [], "Artifact", 3), L("Arcane Signet", [], "Artifact", 2), L("Swords to Plowshares", ["W"], "Instant", 1), L("Counterspell", ["U"], "Instant", 2), L("Cultivate", ["G"], "Sorcery", 1), L("Lightning Greaves", [], "Artifact — Equipment", 1), L("Heartless Act", ["B"], "Instant", 1), L("Blasphemous Act", ["R"], "Sorcery", 1)]
    .filter((l) => !(DEAD && l.colorIdentity.length === 0));
  const [filters, setFilters] = React.useState<any>({ ...NO_SPARE_FILTERS, colors: COLORS });
  const [sort, setSort] = React.useState<any>("wanted");
  const shown = lines.filter((l) => (filters.colors[0] === "C" ? l.colorIdentity.length === 0 : filters.colors.every((c: string) => l.colorIdentity.includes(c)))).length;
  return <div className="px-[16px] pt-[14px] md:px-[22px]"><SparesChassis lines={lines} shown={shown} filters={filters} onFilters={setFilters} sort={sort} onSort={setSort} /></div>;
}

function Intake() {
  const themes = ["Dinosaurs", "Dragons", "Tokens", "+1/+1 Counters", "Landfall", "Spellslinger"].map((l) => ({ slug: l.toLowerCase().replace(/[^a-z0-9]+/g, "-"), label: l, commanders: 40 })) as any;
  const initial: any = { ...parseLiveParams(new URLSearchParams()), colors: COLORS.map((c) => c.toLowerCase()) };
  return <div className="md:px-[40px] md:pt-[24px]"><IntakeForm themes={themes} sets={[]} initial={initial} standing={{ used: 0, limit: 1, nextAt: null, reopensAt: null, ownerShare: false, welcome: 12 } as any} /></div>;
}

const BOARDS: Record<string, () => React.ReactElement> = { col: Collection, rack: Rack, decks: Decks, precons: Precons, pick: Pick, sets: Sets, spares: Spares, intake: Intake };
createRoot(document.getElementById("root")!).render(React.createElement(BOARDS[FIX.board]));
