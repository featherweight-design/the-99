import * as React from "react";
import { createRoot } from "react-dom/client";
import { FilterBar } from "@/components/collection/filter-bar";
import { QuickFilterStrip, type StripCounts, type QuickPressed } from "@/components/collection/quick-filter-strip";
import { DeckFilterSheet } from "@/components/decks/deck-filter-sheet";
import { FilterSheet as RackSheet } from "@/components/commanders/rack/filter-sheet";
import { SetGridView } from "@/components/sets/set-grid-view";
import { placeCells } from "@/lib/sets/completion";
import { collectionChips } from "@/lib/collection/chips";
import { AvailabilityGlyph } from "@/components/ui/availability-marker";
import { defaultParams } from "@/lib/commanders/lane-params";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";

const FIX: any = (window as any).FIX;

const TYPES: [string, number][] = [["Creature", 1284], ["Instant", 342], ["Sorcery", 288], ["Artifact", 405], ["Enchantment", 217], ["Planeswalker", 18], ["Land", 611]];
const AVAIL: [any, string, number][] = [["free", "In no deck", 2210], ["soft", "In a draft", 96], ["hard", "In a deck", 488], ["over", "Over-committed", 7]];

function Collection() {
  const f = FIX.filters ?? {};
  const [filters, setFilters] = React.useState<any>({ search: f.search ?? "", colors: f.colors ?? [], types: f.types ?? [], setCodes: f.setCodes ?? [], availability: f.availability ?? [] });
  const [pressed, setPressed] = React.useState<QuickPressed | undefined>(FIX.pressed);
  const counts: StripCounts = FIX.quick ?? { free: 2210, combos: 14, gc: 23, tutor: 41, turns: 6, mld: 3, foil: 187 } as any;
  const named = (xs: string[]) => xs.map((x) => ({ code: x, label: x }));
  const chips: any[] = collectionChips(filters, { types: named(TYPES.map((t) => t[0])), sets: [{ code: "blb", label: "Bloomburrow" }, { code: "dsk", label: "Duskmourn" }, { code: "otj", label: "Outlaws of Thunder Junction" }], availability: AVAIL.map(([c, l]) => ({ code: c, label: l })) })
    .map((c: any) => ({ ...c, onRemove() {}, leading: c.markers?.length ? <span aria-hidden className="flex shrink-0 items-center gap-[3px]">{c.markers.map((m: any) => <AvailabilityGlyph key={m} state={m} seam="var(--bg)" />)}</span> : undefined }));
  const strip = (layout: "wide" | "phone") => <QuickFilterStrip counts={counts} pressed={pressed} onPress={(k) => setPressed(pressed === k ? undefined : k)} layout={layout} />;
  const sc = FIX.scale ?? 1;
  return (
    <div className="flex flex-col">
      <FilterBar
        colorOptions={["W", "U", "B", "R", "G"].map((c) => ({ code: c, label: c, count: 300, disabled: false }))}
        shown={FIX.shown ?? 2801} total={2801} chips={chips}
        quickWide={strip("wide")} quickPhone={strip("phone")} quickActive={pressed !== undefined}
        onClearAll={() => {}} announceId={0} revision="r" warnResult={false}
        resultLine={FIX.wide ? `${(FIX.shown ?? 2801).toLocaleString()} of 2,801 cards · 3,412 copies` : `${(FIX.shown ?? 2801).toLocaleString()} cards`}
        filters={filters} sort={"name" as any} sortDirection={"asc" as any} view={"grid" as any}
        setOptions={[["dsk", "Duskmourn: House of Horror", 186], ["blb", "Bloomburrow", 212], ["otj", "Outlaws of Thunder Junction", 140], ["otc", "Outlaws of Thunder Junction Commander", 48], ["mh3", "Modern Horizons 3", 97], ["m3c", "Modern Horizons 3 Commander", 31], ["sld", "Secret Lair Drop", 12]].map(([code, label, count]: any) => ({ code, label, hint: code.toUpperCase(), count: Math.round(count * sc), disabled: false, releasedAt: "2024-08-02" }))}
        typeOptions={TYPES.map(([l, n]) => ({ code: l, label: l, count: Math.round(n * sc), disabled: Math.round(n * sc) === 0 }))}
        availabilityOptions={AVAIL.map(([c, l, n]) => ({ code: c, label: l, count: Math.round(n * sc), disabled: Math.round(n * sc) === 0 }))}
        availabilityOk announcement="" onAnnounce={() => {}}
        onFiltersChange={(n) => setFilters(n)} onSortChange={() => {}} onViewChange={() => {}}
      />
    </div>
  );
}

function Decks() {
  const [filters, setFilters] = React.useState<any>({ statuses: FIX.statuses ?? [], states: [], colours: [], played: FIX.played ?? null, search: "" });
  return <DeckFilterSheet open filters={filters} onChange={setFilters} shown={FIX.shown ?? 12} total={14} onDismiss={() => {}} />;
}

function Rack() {
  const [params, setParams] = React.useState<any>({ ...defaultParams("discover"), ...(FIX.params ?? {}) });
  const themes = [["tokens", "Tokens", 412], ["counters", "+1/+1 Counters", 288], ["elves", "Elves", 96, "typal"], ["aristocrats", "Aristocrats", 241], ["spellslinger", "Spellslinger", 199], ["landfall", "Landfall", 133], ["artifacts", "Artifacts", 177]];
  if (FIX.longTheme) themes.splice(2, 0, ["legends", "Legends Matter (Historic)", 1034]);;
  return <RackSheet open onOpenChange={() => {}} params={params} lane="discover" onChange={setParams} shown={FIX.shown ?? 1240} total={2100}
    resultLine={`${(FIX.shown ?? 1240).toLocaleString()} commanders`}
    themeOptions={themes.map(([code, label, count, hint]: any) => ({ code, label, count, hint, disabled: false }))} />;
}

function Sets() {
  const names = ["Abhorrent Oculus", "Acrobatic Cheerleader", "Altanak, the Thrice-Called", "Appendage Amalgam", "Arabella, Abandoned Doll", "Balemurk Leech", "Bashful Beastie", "Bear Trap", "Beastie Beatdown", "Bedhead Beastie", "Ball of Twine", "Blazemire Verge", "Bleeding Woods", "Boilerbilges Ripper", "Break Down the Door", "Brineborn Cutthroat", "Broodspinner", "Burnout", "Cackling Slasher", "Clammy Prowler", "Clockwork Percussionist", "Cockroach", "Come Back Wrong", "Conductive Machete", "Coordinated Clobbering", "Cracked Skull", "Cryptid Inspector", "Cult Healer", "Cursed Recording", "Cursed Windbreaker"];
  const R = ["common", "uncommon", "rare", "mythic"];
  const ci = ["B", "W", "G", "U", "B", "B", "R", "G", "G", "R", "W", "R", "R", "R", "R", "U", "B", "R", "B", "U", "R", "B", "B", "R", "G", "B", "G", "W", "R", "U"];
  const printings = names.map((n, i) => ({ scryfallId: "s" + i, oracleId: "o" + i, collectorNumber: String(i + 1), name: n, imageUriSmall: null, imageUri: null, colorIdentity: [ci[i]], rarity: R[i % 7 === 0 ? 3 : i % 3], booster: true, isVariant: false }));
  const owned = [1, 2, 5, 7, 8, 10, 11, 12, 14, 16, 17, 19, 20, 22, 25, 28];
  const holdings = owned.map((n) => ({ oracleId: "o" + (n - 1), collectorNumber: String(n), finish: "nonfoil" }));
  const now = "2026-12-04T00:00:00Z";
  return (
    <CardDetailProvider fetchCard={(async () => null) as any}><main className="mx-auto w-full max-w-[1180px] px-[16px] pb-[40px] md:px-[34px]">
      <SetGridView code="dsk" name="Duskmourn: House of Horror" iconSvgUri={null} releasedAt="2024-09-27" ownedFingerprint="" artGeneration={0}
        cells={placeCells(printings as any, holdings as any)} prices={printings.map((p, i) => ({ scryfallId: p.scryfallId, cents: 25 + i * 37, foilCents: null, etchedCents: null, asOf: now }))}
        newestAsOf={now} baseSetSize={30} staleAsOf={null} {...({} as any)} />
    </main></CardDetailProvider>
  );
}

const BOARDS: Record<string, () => React.ReactElement> = { col: Collection, decks: Decks, rack: Rack, sets: Sets };
createRoot(document.getElementById("root")!).render(React.createElement(BOARDS[FIX.board]));
