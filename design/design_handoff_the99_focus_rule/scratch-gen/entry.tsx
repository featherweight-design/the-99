import * as React from "react";
import { createRoot } from "react-dom/client";
import { ComboPartnersDetail } from "@/components/cards/combo-partners-detail";
import { DismissButton } from "@/components/feed/dismiss";
import { QuickFilterStrip } from "@/components/collection/quick-filter-strip";
import { SegmentedSwitch } from "@/components/ui/segmented-switch";
import { WaysGroup } from "@/components/collection/ways-group";
import { PreconTile } from "@/components/decks/precons/precon-tile";
import { SearchField } from "@/components/ui/text-field";
import { PrimaryButton, GhostButton } from "@/components/ui/button";

const FIX: any = (window as any).FIX;
const phone = FIX.w < 768;
const other = (name: string, where: any, state = "elsewhere") => ({ oracleId: name, name, state, mustBeCommander: false, decks: where.decks ?? [], where, imageUri: null, isCommander: false });
const combo = (id: string, o: any, produces: string[]) => ({ variantId: id, others: [o], produces, steps: null, manaNeeded: null, manaValueNeeded: null, notablePrerequisites: null, usesCommander: false });
const CARD: any = {
  oracleId: "demonic", name: "Demonic Consultation", printedName: "Demonic Consultation",
  cardCombos: { inScope: false, combos: [
    combo("v1", other("Thassa's Oracle", { kind: "elsewhere", decks: [{ id: "d1", name: "Kinnan, the Flash Engine", committed: true }, { id: "d2", name: "Tymna Thrasios", committed: true }] }), ["Win the game"]),
    combo("v2", other("Laboratory Maniac", { kind: "spare" }, "owned"), ["Win the game"]),
    combo("v3", other("Jace, Wielder of Mysteries", { kind: "notOwned", cents: 1899, soldOut: false, qualifier: null }, "notOwned"), ["Win the game"]),
  ] },
};
const PRECON: any = { fileName: "x", name: "Blood Rites", setCode: "MOC", releaseDate: "2023-04-21", twinName: null,
  commanders: [{ oracleId: "g", name: "Gisa, the Hellraiser", imageUri: "/art/gisa.jpg", colorIdentity: ["B"] }], identity: ["B"], owned: 61, of: 100, unmapped: 0, built: [] };

function Spec({ id, label, children, w }: { id: string; label: string; children: React.ReactNode; w?: number }) {
  return (
    <section data-spec={id} className="p-[20px]" style={{ width: w }}>
      <div className="mb-[10px] font-mono text-[9.5px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{label}</div>
      {children}
    </section>
  );
}

function App() {
  const [seg, setSeg] = React.useState<"cards" | "decks" | "stats">("cards");
  const panel = phone ? 350 : 520;
  return (
    <div className="flex flex-col gap-[8px] p-[12px]">
      <Spec id="text" label="Card details · combo lines" w={panel + 40}>
        <div className="rounded-[12px] bg-[color:var(--surface)] p-[16px]">
          <ComboPartnersDetail card={CARD} initiallyExpanded onOpenCombo={() => {}} />
        </div>
      </Spec>
      <Spec id="icon" label="What's new · hide" w={panel + 40}>
        <div className="flex items-center gap-[10px] rounded-[12px] bg-[color:var(--surface)] px-[16px] py-[8px] text-[13px] text-[color:var(--fg-body)]">
          <span className="flex-1">New: two-card combos on Collection</span>
          <DismissButton title="Two-card combos" onPress={() => {}} />
        </div>
      </Spec>
      <Spec id="chip" label="Collection · quick filters" w={panel + 40}>
        <QuickFilterStrip counts={{ free: 212, combos: 9, gc: 14, tutor: 22, turns: 3, mld: 0, foil: 31, token: 12 } as any} pressed={"gc" as any} onPress={() => {}} layout={phone ? "phone" : "wide"} />
      </Spec>
      <Spec id="segment" label="Switch" w={panel + 40}>
        <SegmentedSwitch kind="tabs" ariaLabel="View" value={seg} onChange={setSeg as any}
          segments={[{ value: "cards", label: "Cards" }, { value: "decks", label: "Decks" }, { value: "stats", label: "Stats" }] as any} />
      </Spec>
      <Spec id="row" label="Collection · ways to add" w={panel + 40}>
        <div className="rounded-[12px] bg-[color:var(--surface)] px-[16px] pb-[12px]">
          <WaysGroup surface="empty" precons onAddCards={() => {}} />
        </div>
      </Spec>
      <Spec id="tile" label="Precons · tile" w={phone ? 210 : 260}>
        <ul className="m-0 grid list-none p-0"><PreconTile row={PRECON} href="/decks/precons/x" eager /></ul>
      </Spec>
      <Spec id="field" label="Search" w={panel + 40}>
        <SearchField placeholder="Search your cards" aria-label="Search" />
      </Spec>
      <Spec id="button" label="Buttons" w={panel + 40}>
        <div className="flex gap-[12px]">
          <PrimaryButton className="min-h-[44px] px-[16px] text-[13px]" data-t="primary">Save deck</PrimaryButton>
          <GhostButton className="min-h-[44px] px-[16px] text-[13px]" data-t="ghost">Cancel</GhostButton>
        </div>
      </Spec>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
